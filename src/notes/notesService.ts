import { getRandomValues } from 'expo-crypto';
import type { Store } from '../store/types';
import { withStoreLock } from '../store/lock';
import type { FileRecord } from '../model/types';
import { extractTitle, newUlid, parseNote, serializeNote } from '../model/note';
import { inboxFileName, slugify, uniqueName } from '../model/naming';
import { makeConflictCopy } from '../sync/decide';
import { clashedFields, CONFLICT_FIELDS, TEXT_FIELD } from '../model/conflictFields';
import { keepVaults } from '../model/keepVaults';
import { cleanTag, cleanTags } from './noteTags';
import { restoreFile } from '../model/restoreFile';

export type SaveResult =
  | { kind: 'saved' }
  // The stored body changed under the editor (sync): the editor's text went to a conflict copy.
  | { kind: 'conflict'; copyLocalId: string }
  // The record was removed/deleted under the editor: its text now lives in a new record.
  | { kind: 'recreated'; localId: string };

type Folder = 'inbox' | 'notes';

const RETRY_MS = [1000, 5000, 15000, 60000];

const folderOf = (path: string) => path.slice(0, path.indexOf('/'));
/**
 * A record's note. A file written without a YAML header (by hand, in Obsidian) gets one when it is
 * saved; its type then follows its folder: an Inbox file is an idea, as Kompas writes them.
 */
function noteOf(r: FileRecord) {
  const p = parseNote(r.content);
  if (!p.hadFrontmatter && folderOf(r.path) === 'inbox') p.type = 'idea';
  return p;
}
const fileNameOf = (path: string) => path.slice(path.lastIndexOf('/') + 1);

export function createNotesService(store: Store, deviceTag: string, now: () => Date = () => new Date()) {
  // Paths of all live local records, optionally excluding the record being renamed.
  async function takenPaths(excludeLocalId?: string): Promise<Set<string>> {
    const all = await store.getAll();
    return new Set(all.filter((r) => !r.deleted && r.localId !== excludeLocalId).map((r) => r.path));
  }

  async function create(path: string, content: string): Promise<FileRecord> {
    const rec: FileRecord = {
      localId: newUlid(),
      driveItemId: null,
      path,
      content,
      baseContent: null,
      remoteETag: null,
      remoteCTag: null,
      dirty: true,
      pendingRename: null,
      deleted: false,
    };
    await store.put(rec);
    return rec;
  }

  async function mustGet(localId: string): Promise<FileRecord> {
    const r = await store.get(localId);
    if (!r) throw new Error(`File not found: ${localId}`);
    return r;
  }

  // Rename a record locally. A never-uploaded record just changes path; an uploaded one also
  // gets pendingRename = new file name. For makeNote the folder changes too (inbox -> notes):
  // we keep the new full path in `path` and assume the sync engine (Tasks 8/10) moves the
  // item on the server by path, using pendingRename only for the new name.
  function withPath(r: FileRecord, newPath: string): FileRecord {
    return {
      ...r,
      path: newPath,
      pendingRename: r.driveItemId ? fileNameOf(newPath) : r.pendingRename,
    };
  }

  // Every mutating method runs read-modify-write inside the store-wide lock, shared with the
  // sync engine, so concurrent writers cannot overwrite each other or pick the same path.
  const locked = <T>(fn: () => Promise<T>): Promise<T> => withStoreLock(store, fn);

  async function saveBodyUnlocked(localId: string, body: string, baseBody?: string): Promise<SaveResult> {
    const r = await store.get(localId);

    const at = now();
    const iso = at.toISOString();
    if (!r || r.deleted) {
      const prev = r ? parseNote(r.content) : null;
      const path = uniqueName('notes', slugify(extractTitle(body)), await takenPaths());
      const content = serializeNote({
        id: null,
        type: 'note',
        created: prev?.created ?? iso,
        updated: iso,
        tags: prev?.tags ?? [],
        extra: prev?.extra ?? {},
        body,
        hadFrontmatter: true,
      });
      return { kind: 'recreated', localId: (await create(path, content)).localId };
    }
    const p = noteOf(r);
    if (p.body === body) return { kind: 'saved' };
    if (baseBody !== undefined && p.body !== baseBody) {
      const mine = serializeNote({ ...p, body, updated: iso });
      const c = makeConflictCopy(mine, r.path, deviceTag, at, null, [TEXT_FIELD]);
      const slash = c.path.lastIndexOf('/');
      const path = uniqueName(c.path.slice(0, slash), c.path.slice(slash + 1).replace(/\.md$/i, ''), await takenPaths());
      return { kind: 'conflict', copyLocalId: (await create(path, c.content)).localId };
    }
    p.body = body;
    p.updated = iso;
    await store.put({ ...r, content: serializeNote(p), dirty: true });
    return { kind: 'saved' };
  }

  async function renameUnlocked(localId: string): Promise<void> {
    const r = await mustGet(localId);
    if (r.deleted || folderOf(r.path) !== 'notes') return;
    const slug = slugify(extractTitle(parseNote(r.content).body));
    const target = uniqueName('notes', slug, await takenPaths(localId));
    if (target.toLowerCase() === r.path.toLowerCase()) return;
    await store.put(withPath(r, target));
  }

  // Saves handed over by an editor that closed while its save was failing (the local store refused
  // it): tried again here, later and later, until the text is in the store. One per note; a newer
  // text for the same note replaces the older one. Sync uploads it from the store as usual.
  const retrying = new Map<string, ReturnType<typeof setTimeout>>();
  function keepSaving(localId: string, body: string, baseBody: string | undefined, attempt = 0): void {
    const before = retrying.get(localId);
    if (before) clearTimeout(before);
    const timer = setTimeout(
      () => {
        retrying.delete(localId);
        // Saved, it also gets the name of its title, as the editor would have done on closing. A note
        // deleted by sync meanwhile comes back as a new note (typed text wins, as in the editor);
        // one deleted on this device has no retry left (deleteUnlocked cancels it).
        locked(async () => {
          if ((await saveBodyUnlocked(localId, body, baseBody)).kind === 'saved') await renameUnlocked(localId);
        }).catch((e) => {
          console.warn('Saving note failed again', e);
          if (!retrying.has(localId)) keepSaving(localId, body, baseBody, attempt + 1);
        });
      },
      RETRY_MS[Math.min(attempt, RETRY_MS.length - 1)],
    );
    retrying.set(localId, timer);
  }

  async function deleteUnlocked(localId: string): Promise<FileRecord> {
    const r = await mustGet(localId);
    const pending = retrying.get(localId); // a retried save of a deleted note is dropped
    if (pending) clearTimeout(pending);
    retrying.delete(localId);
    if (r.driveItemId === null) await store.remove(localId);
    else await store.put({ ...r, deleted: true });
    return r;
  }

  // The live record whose frontmatter id is the copy's conflictOf, or null when it is gone.
  async function originalOf(copy: FileRecord): Promise<FileRecord | null> {
    const of = parseNote(copy.content).extra.conflictOf;
    if (of == null) return null;
    const all = await store.getAll();
    const hit = all.find((r) => !r.deleted && r.localId !== copy.localId && parseNote(r.content).id === String(of));
    return hit ? store.get(hit.localId) : null; // as the database has it now (another window may have written)
  }

  // An Inbox idea becomes a note: type note, moved to notes/ under a name from its first line,
  // with any extra fields given (a project).
  async function toNotes(localId: string, fields: Record<string, unknown>): Promise<void> {
    const r = await mustGet(localId);
    if (r.deleted || folderOf(r.path) !== 'inbox') return;
    const p = parseNote(r.content);
    p.type = 'note';
    p.updated = now().toISOString();
    Object.assign(p.extra, fields);
    const target = uniqueName('notes', slugify(extractTitle(p.body)), await takenPaths(localId));
    await store.put(withPath({ ...r, content: serializeNote(p), dirty: true }, target));
  }

  async function setArchived(localId: string, on: boolean): Promise<void> {
    const r = await mustGet(localId);
    if (r.deleted) return;
    const p = noteOf(r);
    if (on) p.extra.archived = true;
    else delete p.extra.archived;
    p.updated = now().toISOString();
    await store.put({ ...r, content: serializeNote(p), dirty: true });
  }

  async function dropConflictOf(copy: FileRecord): Promise<void> {
    const p = noteOf(copy);
    delete p.extra.conflictOf;
    delete p.extra[CONFLICT_FIELDS];
    await store.put({ ...copy, content: serializeNote(p), dirty: true });
  }

  async function retag(from: string, to: string | null): Promise<void> {
    if (!from || from === to) return;
    const iso = now().toISOString();
    for (const seen of await store.getAll()) {
      if (seen.deleted || folderOf(seen.path) !== 'notes' || !noteOf(seen).tags.includes(from)) continue;
      const r = await store.get(seen.localId); // as the database has it now (another window may have written)
      if (!r || r.deleted) continue;
      const p = noteOf(r);
      p.tags = cleanTags(p.tags.flatMap((t) => (t === from ? (to ? [to] : []) : [t])));
      p.updated = iso;
      await store.put({ ...r, content: serializeNote(p), dirty: true });
    }
  }

  return {
    /** An Inbox idea; a pasted link also saves `url` (the link stays the body, spec 8.6). */
    createIdea: (text: string, extra?: { url?: string }): Promise<FileRecord> =>
      locked(async () => {
        const at = now();
        const iso = at.toISOString();
        const full = inboxFileName(at, deviceTag);
        const base = fileNameOf(full).replace(/\.md$/, '');
        const path = uniqueName('inbox', base, await takenPaths());
        const content = serializeNote({
          id: null,
          type: 'idea',
          created: iso,
          updated: iso,
          tags: [],
          extra: extra?.url ? { url: extra.url } : {},
          body: text,
          hadFrontmatter: true,
        });
        return create(path, content);
      }),

    /** Sets fields on a note's frontmatter; null removes the field (a note's section: `group`). */
    setFields: (localId: string, patch: Record<string, unknown>): Promise<void> =>
      locked(async () => {
        const r = await mustGet(localId);
        if (r.deleted) return;
        const p = noteOf(r);
        for (const [k, v] of Object.entries(patch)) {
          if (v === null || v === undefined) delete p.extra[k];
          else p.extra[k] = v;
        }
        p.updated = now().toISOString();
        await store.put({ ...r, content: serializeNote(p), dirty: true });
      }),

    /** Sets a note's tags (clean and unique) in its header. */
    setTags: (localId: string, tags: string[]): Promise<void> =>
      locked(async () => {
        const r = await mustGet(localId);
        if (r.deleted) return;
        const p = noteOf(r);
        const next = cleanTags(tags);
        if (next.join('\n') === p.tags.join('\n')) return;
        p.tags = next;
        p.updated = now().toISOString();
        await store.put({ ...r, content: serializeNote(p), dirty: true });
      }),

    /** The note's id for links to it, given once the first time something links to the note. */
    ensureId: (localId: string): Promise<string> =>
      locked(async () => {
        const r = await mustGet(localId);
        const p = noteOf(r);
        if (p.id) return p.id;
        p.id = newUlid();
        await store.put({ ...r, content: serializeNote(p), dirty: true });
        return p.id;
      }),

    /** Renames a tag in every note (Settings › Tags); a note that has both keeps one. */
    renameTag: (from: string, to: string): Promise<void> => locked(() => retag(cleanTag(from), cleanTag(to))),

    /** Takes a tag out of every note. */
    removeTag: (tag: string): Promise<void> => locked(() => retag(cleanTag(tag), null)),

    /** Archived ideas leave the list; `archived: true` is a field, so it merges like any other. */
    archive: (localId: string): Promise<void> => locked(() => setArchived(localId, true)),
    unarchive: (localId: string): Promise<void> => locked(() => setArchived(localId, false)),

    /** A new empty note; `extra` goes into its frontmatter (a Health section's collection and section). */
    createNote: (extra: Record<string, unknown> = {}): Promise<FileRecord> =>
      locked(async () => {
        const iso = now().toISOString();
        const path = uniqueName('notes', 'untitled', await takenPaths());
        const content = serializeNote({
          id: null,
          type: 'note',
          created: iso,
          updated: iso,
          tags: [],
          extra: { ...extra },
          body: '',
          hadFrontmatter: true,
        });
        return create(path, content);
      }),

    /**
     * Saves the editor's body. `baseBody` is the body the editor last loaded or saved; when given
     * and the stored body no longer matches it (sync replaced the content), the stored text is
     * left alone and the editor's text is saved as a conflict copy. A missing or deleted record is
     * re-created as a new note (edit beats delete). Without `baseBody` there is no staleness check.
     */
    saveBody: (localId: string, body: string, baseBody?: string): Promise<SaveResult> =>
      locked(() => saveBodyUnlocked(localId, body, baseBody)),

    /**
     * Keeps trying to save a body whose save failed when its editor closed (same rules as
     * saveBody, so text changed meanwhile goes to a conflict copy, never over it).
     */
    keepSaving: (localId: string, body: string, baseBody?: string): void => keepSaving(localId, body, baseBody),

    applyTitleRename: (localId: string): Promise<void> => locked(() => renameUnlocked(localId)),

    makeNote: (localId: string): Promise<void> => locked(() => toNotes(localId, {})),

    /** Make an Inbox idea a note that belongs to a project (its `project` field is the project's id). */
    moveTo: (localId: string, to: { project: string }): Promise<void> => locked(() => toNotes(localId, { project: to.project })),

    /** Returns the file as it was, for `restore`. */
    deleteFile: (localId: string): Promise<FileRecord> => locked(() => deleteUnlocked(localId)),

    /** Undo of `deleteFile`. */
    restore: (gone: FileRecord): Promise<void> => locked(() => restoreFile(store, gone)),

    /** Conflict copies (live records with conflictOf), each with its original or null if gone. */
    async listConflicts(): Promise<{ copy: FileRecord; original: FileRecord | null }[]> {
      const all = (await store.getAll()).filter((r) => !r.deleted);
      const copies = all.filter((r) => parseNote(r.content).extra.conflictOf != null);
      return copies.map((copy) => {
        const of = String(parseNote(copy.content).extra.conflictOf);
        const original = all.find((r) => r.localId !== copy.localId && parseNote(r.content).id === of) ?? null;
        return { copy, original };
      });
    },

    /**
     * The copy's version replaces the original's: what clashed, or in a copy that doesn't say, body, tags
     * and every other field (a settings or day file's values live in fields, not the body). The original
     * keeps its id and created date, and its Private password. Then the copy is deleted.
     */
    resolveConflictKeepMine: (copyId: string): Promise<void> =>
      locked(async () => {
        const copy = await store.get(copyId);
        if (!copy || copy.deleted) return;
        const original = await originalOf(copy);
        if (!original) return dropConflictOf(copy); // nothing to merge into: keep the text as a note
        const o = parseNote(original.content);
        const c = parseNote(copy.content);
        const only = clashedFields(c.extra);
        const takes = (k: string) => !only || only.includes(k);
        const { conflictOf: _of, [CONFLICT_FIELDS]: _fields, ...theirs } = c.extra;
        let extra = theirs;
        if (only) {
          extra = { ...o.extra };
          for (const k of only) {
            if (k in theirs) extra[k] = theirs[k];
            else delete extra[k];
          }
        }
        delete extra.vault;
        delete extra.vaultOther;
        const content = serializeNote({
          ...o,
          type: takes('type') ? c.type : o.type,
          tags: takes('tags') ? c.tags : o.tags,
          extra: keepVaults(extra, o.extra, c.extra),
          body: takes(TEXT_FIELD) ? c.body : o.body,
          updated: now().toISOString(),
        });
        if (content !== original.content) await store.put({ ...original, content, dirty: true });
        await deleteUnlocked(copyId);
      }),

    resolveConflictKeepTheirs: (copyId: string): Promise<void> =>
      locked(async () => {
        const copy = await store.get(copyId);
        if (!copy || copy.deleted) return;
        const original = await originalOf(copy);
        if (original) {
          const o = parseNote(original.content);
          const extra = keepVaults(o.extra, parseNote(copy.content).extra);
          if (JSON.stringify(extra) !== JSON.stringify(o.extra))
            await store.put({ ...original, content: serializeNote({ ...o, extra }), dirty: true });
        }
        await deleteUnlocked(copyId);
      }),

    resolveConflictKeepBoth: (copyId: string): Promise<void> =>
      locked(async () => {
        const copy = await store.get(copyId);
        if (!copy || copy.deleted) return;
        await dropConflictOf(copy);
      }),

    async list(folder: Folder): Promise<FileRecord[]> {
      const all = await store.getAll();
      const key = (r: FileRecord) => {
        const p = parseNote(r.content);
        return p.updated ?? p.created ?? '';
      };
      return all
        .filter((r) => !r.deleted && folderOf(r.path) === folder && parseNote(r.content).extra.archived !== true)
        .map((r) => ({ r, k: key(r) }))
        .sort((a, b) => (a.k < b.k ? 1 : a.k > b.k ? -1 : a.r.localId < b.r.localId ? 1 : -1))
        .map((x) => x.r);
    },
  };
}

export async function getDeviceTag(store: Store, platform: 'web' | 'ios'): Promise<string> {
  const existing = await store.getMeta('deviceTag');
  if (existing) return existing;
  const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = new Uint8Array(4);
  getRandomValues(bytes);
  const suffix = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
  const tag = `${platform === 'web' ? 'pc' : 'iphone'}${suffix}`;
  await store.setMeta('deviceTag', tag);
  return tag;
}
