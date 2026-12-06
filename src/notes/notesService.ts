import { getRandomValues } from 'expo-crypto';
import type { Store } from '../store/types';
import type { FileRecord } from '../model/types';
import { extractTitle, newUlid, parseNote, serializeNote } from '../model/note';
import { inboxFileName, slugify, uniqueName } from '../model/naming';

type Folder = 'inbox' | 'notes';

const folderOf = (path: string) => path.slice(0, path.indexOf('/'));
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

  // Service-wide mutex: every mutating method runs read-modify-write inside this lock,
  // so concurrent calls cannot overwrite each other or pick the same path.
  let chain: Promise<unknown> = Promise.resolve();
  function locked<T>(fn: () => Promise<T>): Promise<T> {
    const run = chain.then(fn, fn);
    chain = run.catch(() => undefined);
    return run;
  }

  return {
    createIdea: (text: string): Promise<FileRecord> => locked(async () => {
      const at = now();
      const iso = at.toISOString();
      const full = inboxFileName(at, deviceTag);
      const base = fileNameOf(full).replace(/\.md$/, '');
      const path = uniqueName('inbox', base, await takenPaths());
      const content = serializeNote({
        id: null, type: 'idea', created: iso, updated: iso, tags: [], extra: {}, body: text, hadFrontmatter: true,
      });
      return create(path, content);
    }),

    createNote: (): Promise<FileRecord> => locked(async () => {
      const iso = now().toISOString();
      const path = uniqueName('notes', 'untitled', await takenPaths());
      const content = serializeNote({
        id: null, type: 'note', created: iso, updated: iso, tags: [], extra: {}, body: '', hadFrontmatter: true,
      });
      return create(path, content);
    }),

    saveBody: (localId: string, body: string): Promise<void> => locked(async () => {
      const r = await mustGet(localId);
      const p = parseNote(r.content);
      if (p.body === body) return;
      p.body = body;
      p.updated = now().toISOString();
      await store.put({ ...r, content: serializeNote(p), dirty: true });
    }),

    applyTitleRename: (localId: string): Promise<void> => locked(async () => {
      const r = await mustGet(localId);
      if (r.deleted || folderOf(r.path) !== 'notes') return;
      const slug = slugify(extractTitle(parseNote(r.content).body));
      const target = uniqueName('notes', slug, await takenPaths(localId));
      if (target.toLowerCase() === r.path.toLowerCase()) return;
      await store.put(withPath(r, target));
    }),

    makeNote: (localId: string): Promise<void> => locked(async () => {
      const r = await mustGet(localId);
      if (r.deleted || folderOf(r.path) !== 'inbox') return;
      const p = parseNote(r.content);
      p.type = 'note';
      p.updated = now().toISOString();
      const target = uniqueName('notes', slugify(extractTitle(p.body)), await takenPaths(localId));
      await store.put(withPath({ ...r, content: serializeNote(p), dirty: true }, target));
    }),

    deleteFile: (localId: string): Promise<void> => locked(async () => {
      const r = await mustGet(localId);
      if (r.driveItemId === null) await store.remove(localId);
      else await store.put({ ...r, deleted: true });
    }),

    async list(folder: Folder): Promise<FileRecord[]> {
      const all = await store.getAll();
      const key = (r: FileRecord) => {
        const p = parseNote(r.content);
        return p.updated ?? p.created ?? '';
      };
      return all
        .filter((r) => !r.deleted && folderOf(r.path) === folder)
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
