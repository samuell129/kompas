// Tasks and projects (spec 8.1): one file each in tasks/ or projects/, named after the title when
// created (tasks/buy-milk.md). Each has a ULID `id` in its frontmatter, and records point at each
// other by that id (a task's `project`, `dependsOn`, `linked`), so renaming changes no link and
// never renames the file. Fields are kept flat so two devices editing different fields merge (5.3).
import type { CollectionFolder } from '../collections/collectionsModel';
import type { GodFolder } from '../god/godModel';
import type { MoneyFolder } from '../money/moneyModel';
import type { Store } from '../store/types';
import type { FileRecord } from '../model/types';
import { findByPath } from '../model/fixedFile';
import { withStoreLock } from '../store/lock';
import { newUlid, parseNote, serializeNote, splitFrontmatter } from '../model/note';
import { slugify, uniqueName } from '../model/naming';
import { restoreFile } from '../model/restoreFile';
import { writeTyped, type TypedEdit } from '../model/typedSave';
import { withStatus, type TaskStatus } from '../tasks/task';
import { nextDate, nextFields, nextId, skipped } from '../tasks/repeating';

export type RecordFields = Record<string, unknown>;
export type RecordFolder = 'tasks' | 'projects' | 'goals' | 'routines' | GodFolder | CollectionFolder | MoneyFolder;

const isEmpty = (v: unknown) => v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);

/** A copy of `fields` with `key` set; an empty value ('', null, undefined, []) deletes the field. */
export function withValue(fields: RecordFields, key: string, value: unknown): RecordFields {
  const next = { ...fields };
  if (isEmpty(value)) delete next[key];
  else next[key] = value;
  return next;
}

const clean = (fields: RecordFields): RecordFields => Object.fromEntries(Object.entries(fields).filter(([, v]) => !isEmpty(v)));

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function createRecordService(store: Store, now: () => Date = () => new Date(), deviceTag = 'device') {
  const locked = <T>(fn: () => Promise<T>) => withStoreLock(store, fn);

  async function find(id: string): Promise<FileRecord> {
    const hit = (await store.getAll()).find((x) => !x.deleted && splitFrontmatter(x.content)?.fields.id === id);
    const r = hit && (await store.get(hit.localId)); // as the database has it now (another window may have written)
    if (!r || r.deleted) throw new Error(`Record not found: ${id}`);
    return r;
  }

  async function rewrite(id: string, edit: (p: ReturnType<typeof parseNote>) => boolean): Promise<void> {
    const r = await find(id);
    const p = parseNote(r.content);
    if (!edit(p)) return;
    p.updated = now().toISOString();
    await store.put({ ...r, content: serializeNote(p), dirty: true });
  }

  /** The next one of a repeating task, as its own file. Its dates come from the day, not the clock: see nextId. */
  async function addNext(from: ReturnType<typeof parseNote>, date: string, today: string): Promise<void> {
    const files = (await store.getAll()).filter((r) => !r.deleted);
    const id = nextId(String(from.id), date);
    if (files.some((r) => splitFrontmatter(r.content)?.fields.id === id)) return;
    const iso = `${today}T00:00:00.000Z`;
    const extra = clean({ ...nextFields(from.extra, date), repeatOf: from.id });
    const path = uniqueName('tasks', slugify(String(extra.title ?? 'task')), new Set(files.map((r) => r.path)));
    await store.put({
      localId: newUlid(),
      driveItemId: null,
      path,
      content: serializeNote({ ...from, id, created: iso, updated: iso, extra, hadFrontmatter: true }),
      baseContent: null,
      remoteETag: null,
      remoteCTag: null,
      dirty: true,
      pendingRename: null,
      deleted: false,
    });
  }

  /** Takes back the next one, if nobody wrote in it yet. True when there is none left. */
  async function dropNext(id: string): Promise<boolean> {
    for (const r of await store.getAll()) {
      if (r.deleted || splitFrontmatter(r.content)?.fields.repeatOf !== id) continue;
      const p = parseNote(r.content);
      if (p.updated !== p.created || p.extra.status !== 'open') return false;
      if (r.driveItemId === null) await store.remove(r.localId);
      else await store.put({ ...r, deleted: true });
    }
    return true;
  }

  return {
    /**
     * A task's status; `change` adds more to the same save. A repeating task that gets done makes its
     * next one (`next`: that one's date); one that is not done after all takes it back.
     */
    setTaskStatus: (
      id: string,
      status: TaskStatus,
      today: string,
      change: (fields: RecordFields) => RecordFields = (f) => f,
    ): Promise<{ next?: string; wasDone: boolean }> =>
      locked(async () => {
        const before = parseNote((await find(id)).content);
        const wasDone = before.extra.status === 'done';
        const next = status === 'done' && !wasDone ? nextDate(before.extra, today) : undefined;
        // The next one first: a save that fails half way is tried again and finds it there.
        if (next) await addNext(before, next, today);
        const moved = wasDone && status !== 'done' && !!before.extra.repeat && !(await dropNext(id));
        await rewrite(id, (p) => {
          const after = clean(change(withStatus({ ...p.extra }, status, today)));
          if (moved) delete after.repeat; // the one that follows carries the repeat now
          if (same(after, p.extra)) return false;
          p.extra = after;
          return true;
        });
        return { next, wasDone };
      }),

    /** Leaves out this one of a repeating task: the task moves to its next date, which is returned. */
    skipTask: (id: string, today: string): Promise<string | undefined> =>
      locked(async () => {
        let date: string | undefined;
        await rewrite(id, (p) => {
          date = nextDate(p.extra, today);
          if (!date) return false;
          p.extra = clean(skipped(p.extra, date));
          return true;
        });
        return date;
      }),

    /** A new task or project; `name` gives the file name. Returns its id. */
    create: (folder: RecordFolder, type: string, name: string, fields: RecordFields, body = ''): Promise<string> =>
      locked(async () => {
        const id = newUlid();
        const iso = now().toISOString();
        const taken = new Set((await store.getAll()).filter((r) => !r.deleted).map((r) => r.path));
        const path = uniqueName(folder, slugify(name), taken);
        const content = serializeNote({
          id,
          type,
          created: iso,
          updated: iso,
          tags: [],
          extra: clean(fields),
          body,
          hadFrontmatter: true,
        });
        await store.put({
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
        });
        return id;
      }),

    /** The id of folder/<name>.md, made with `fields` when it is not there yet (Money's data files). */
    ensure: (folder: RecordFolder, type: string, name: string, fields: RecordFields): Promise<string> =>
      locked(async () => {
        const path = `${folder}/${slugify(name)}.md`.toLowerCase();
        const r = await findByPath(store, path);
        if (r) {
          const p = parseNote(r.content);
          if (p.id) return p.id;
          p.id = newUlid();
          await store.put({ ...r, content: serializeNote(p), dirty: true });
          return p.id;
        }
        const id = newUlid();
        const iso = now().toISOString();
        const content = serializeNote({
          id,
          type,
          created: iso,
          updated: iso,
          tags: [],
          extra: clean(fields),
          body: '',
          hadFrontmatter: true,
        });
        await store.put({
          localId: newUlid(),
          driveItemId: null,
          path: `${folder}/${slugify(name)}.md`,
          content,
          baseContent: null,
          remoteETag: null,
          remoteCTag: null,
          dirty: true,
          pendingRename: null,
          deleted: false,
        });
        return id;
      }),

    /** Changes the record's own fields; empty values are removed, an unchanged result writes nothing. */
    update: (id: string, change: (fields: RecordFields) => RecordFields): Promise<void> =>
      locked(() =>
        rewrite(id, (p) => {
          const after = clean(change({ ...p.extra }));
          if (same(after, p.extra)) return false;
          p.extra = after;
          return true;
        }),
      ),

    setBody: (id: string, body: string): Promise<void> =>
      locked(() =>
        rewrite(id, (p) => {
          if (p.body === body) return false;
          p.body = body;
          return true;
        }),
      ),

    /** Saves what was typed in the record's boxes; true when some of it went to a new conflict copy. */
    saveTyped: (id: string, edits: TypedEdit[]): Promise<boolean> =>
      locked(async () => writeTyped(store, await find(id), edits, now(), deviceTag)),

    /** The file's id, giving it one first if it has none (notes and ideas are made without one). */
    ensureId: (localId: string): Promise<string> =>
      locked(async () => {
        const r = await store.get(localId);
        if (!r || r.deleted) throw new Error(`File not found: ${localId}`);
        const p = parseNote(r.content);
        if (p.id) return p.id;
        p.id = newUlid();
        p.updated = now().toISOString();
        await store.put({ ...r, content: serializeNote(p), dirty: true });
        return p.id;
      }),

    /** Never-uploaded files go at once; uploaded ones are marked deleted for the sync engine. */
    remove: (id: string): Promise<FileRecord> =>
      locked(async () => {
        const r = await find(id);
        if (r.driveItemId === null) await store.remove(r.localId);
        else await store.put({ ...r, deleted: true });
        return r;
      }),

    /** Undo of `remove`, with the file it returned. */
    restore: (gone: FileRecord): Promise<void> => locked(() => restoreFile(store, gone)),
  };
}

export type RecordService = ReturnType<typeof createRecordService>;
