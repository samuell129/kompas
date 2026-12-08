import type { FileRecord } from '../model/types';
import type { Store } from '../store/types';
import { Offline } from '../graph/GraphClient';
import type { GraphClient, RemoteItem } from '../graph/GraphClient';
import { Unauthorized } from '../auth/types';
import { newUlid, parseNote } from '../model/note';
import { makeConflictCopy } from './decide';
import { mergeNote } from './merge';

export const fileNameOf = (path: string) => path.slice(path.lastIndexOf('/') + 1);

/** 'notes/a.md', 2 -> 'notes/a-2.md' */
export function withSuffix(path: string, n: number): string {
  const m = /^(.*)(\.md)$/i.exec(path);
  return m ? `${m[1]}-${n}${m[2]}` : `${path}-${n}`;
}

/**
 * First candidate of `path` (n=1), path-2, path-3 ... starting at `from` that no other live local
 * record uses (case-insensitive).
 */
export async function freePath(
  store: Store,
  path: string,
  exceptLocalId: string | null,
  from = 1,
): Promise<{ path: string; n: number }> {
  const taken = new Set(
    (await store.getAll())
      .filter((r) => !r.deleted && r.localId !== exceptLocalId)
      .map((r) => r.path.toLowerCase()),
  );
  for (let n = from; ; n++) {
    const p = n === 1 ? path : withSuffix(path, n);
    if (!taken.has(p.toLowerCase())) return { path: p, n };
  }
}

/** Did another writer (the UI) change this record since we read it? */
export function changedSince(a: FileRecord | null, b: FileRecord | null): boolean {
  if (!a || !b) return a !== b;
  return (
    a.content !== b.content ||
    a.dirty !== b.dirty ||
    a.deleted !== b.deleted ||
    a.path !== b.path ||
    a.pendingRename !== b.pendingRename ||
    a.driveItemId !== b.driveItemId ||
    a.remoteCTag !== b.remoteCTag
  );
}

/** Errors that stop the whole run (no point trying the next record). */
export const isFatal = (e: unknown) => e instanceof Offline || e instanceof Unauthorized;

/** Per-record error: rethrow fatal ones, otherwise remember the first message and go on. */
export function noteError(ctx: Ctx, e: unknown) {
  if (isFatal(e)) throw e;
  ctx.firstError ??= e instanceof Error ? e.message : String(e);
}

/** What a vanished item (deleted, no longer .md, moved out of the app folder) looks like. */
export const goneItem = (id: string): RemoteItem => ({ id, path: '', eTag: '', cTag: '', deleted: true });

// ---------- engine context and shared writes ----------

export interface Ctx {
  store: Store;
  graph: GraphClient;
  deviceTag: string;
  now: () => Date;
  conflicts: number;
  queue: string[]; // push work list (localIds); conflict copies made during push join it
  requeued: Set<string>; // records re-queued after their remote item vanished (once each)
  firstError: string | null; // first per-record error; the run then reports status 'error'
}

/**
 * Both sides changed the file. First try a field-by-field merge (spec 5.3): if it works, the record
 * gets the merged text (dirty, so push uploads it). Otherwise the remote text goes to the original
 * record and the local text to a new dirty conflict copy. Call inside the store lock.
 */
export async function resolveConflict(ctx: Ctx, cur: FileRecord, item: RemoteItem, remoteText: string) {
  const { store } = ctx;
  const path = item.path || cur.path;
  const merged = cur.baseContent !== null ? mergeNote(cur.baseContent, cur.content, remoteText) : null;
  if (merged?.ok) {
    const dirty = merged.content !== remoteText;
    await store.put({
      ...cur,
      path,
      content: merged.content,
      baseContent: remoteText,
      remoteETag: item.eTag,
      remoteCTag: item.cTag,
      dirty,
      pendingRename: null,
      deleted: false,
    });
    if (dirty) ctx.queue.push(cur.localId);
    return;
  }
  if (cur.content !== remoteText) {
    // The copy points at the record that keeps the remote text (its id, which differs when two
    // devices made the same fixed-path file on their own).
    const c = makeConflictCopy(cur.content, path, ctx.deviceTag, ctx.now(), parseNote(remoteText).id);
    const copy: FileRecord = {
      localId: newUlid(),
      driveItemId: null,
      path: (await freePath(store, c.path, null)).path,
      content: c.content,
      baseContent: null,
      remoteETag: null,
      remoteCTag: null,
      dirty: true,
      pendingRename: null,
      deleted: false,
    };
    await store.put(copy); // copy first: a crash in between duplicates text, never loses it
    ctx.conflicts++;
    ctx.queue.push(copy.localId);
  }
  await store.put({
    ...cur,
    path,
    content: remoteText,
    baseContent: remoteText,
    remoteETag: item.eTag,
    remoteCTag: item.cTag,
    dirty: false,
    pendingRename: null,
    deleted: false,
  });
}

/**
 * A fixed-path file (day, settings) that this device created on its own turned out to exist on
 * OneDrive already: the other device made it first. Merge ours into it (no common base) and adopt
 * the remote item; if both set a field differently, our text becomes a conflict copy. Never a "-2".
 * Call inside the store lock.
 */
export async function adoptFixed(ctx: Ctx, mine: FileRecord, item: RemoteItem, remoteText: string) {
  const merged = mergeNote(null, mine.content, remoteText);
  if (!merged.ok) {
    await resolveConflict(ctx, { ...mine, driveItemId: item.id, baseContent: null }, item, remoteText);
    return;
  }
  const dirty = merged.content !== remoteText;
  await ctx.store.put({
    ...mine,
    driveItemId: item.id,
    path: item.path,
    content: merged.content,
    baseContent: remoteText,
    remoteETag: item.eTag,
    remoteCTag: item.cTag,
    dirty,
    pendingRename: null,
    deleted: false,
  });
  if (dirty) ctx.queue.push(mine.localId);
}

export const takeRemote =(cur: FileRecord, item: RemoteItem, text: string): FileRecord => ({
  ...cur,
  path: item.path,
  content: text,
  baseContent: text,
  remoteETag: item.eTag,
  remoteCTag: item.cTag,
  dirty: false,
  deleted: false,
  pendingRename: null,
});

