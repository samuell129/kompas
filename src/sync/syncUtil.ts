import type { FileRecord } from '../model/types';
import type { Store } from '../store/types';
import { NameConflict, Offline, PreconditionFailed, ResyncRequired } from '../graph/GraphClient';
import type { GraphClient, RemoteItem } from '../graph/GraphClient';
import { Unauthorized } from '../auth/types';
import { newUlid } from '../model/note';
import { makeConflictCopy } from './decide';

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

/**
 * GraphClient has no NotFound error: httpGraphClient throws `Graph request failed: 404 ...`
 * and the fake throws `404 item not found: ...`.
 */
export function isNotFound(e: unknown): boolean {
  return (
    e instanceof Error &&
    !(
      e instanceof NameConflict ||
      e instanceof PreconditionFailed ||
      e instanceof ResyncRequired ||
      e instanceof Offline ||
      e instanceof Unauthorized
    ) &&
    /\b404\b/.test(e.message)
  );
}

// ---------- engine context and shared writes ----------

export interface Ctx {
  store: Store;
  graph: GraphClient;
  deviceTag: string;
  now: () => Date;
  conflicts: number;
  queue: string[]; // push work list (localIds); conflict copies made during push join it
}

/** Remote text to the original record, local text to a new dirty conflict copy. */
export async function resolveConflict(ctx: Ctx, cur: FileRecord, item: RemoteItem, remoteText: string) {
  const { store } = ctx;
  const path = item.path || cur.path;
  if (cur.content !== remoteText) {
    const c = makeConflictCopy(cur.content, path, ctx.deviceTag, ctx.now());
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

export const takeRemote = (cur: FileRecord, item: RemoteItem, text: string): FileRecord => ({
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

