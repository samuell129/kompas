import type { FileRecord } from '../model/types';
import type { Store } from '../store/types';
import { Offline, ResyncRequired } from '../graph/GraphClient';
import type { GraphClient, RemoteItem } from '../graph/GraphClient';
import { Unauthorized } from '../auth/types';
import { newUlid } from '../model/note';
import { decidePull, type PullAction } from './decide';
import { type Ctx, changedSince, isNotFound, resolveConflict, takeRemote } from './syncUtil';
import { push } from './syncPush';

export interface SyncResult {
  status: 'ok' | 'offline' | 'signed-out' | 'error';
  conflicts: number;
  message?: string;
}

// Rules: the UI writes the same store while we work. After every network call we re-read the
// record and never overwrite text that changed meanwhile. Every store write is one whole record,
// so an error between writes leaves a state the next run can resume from.

const running = new WeakMap<Store, Promise<SyncResult>>();

export function runSync(deps: {
  store: Store;
  graph: GraphClient;
  deviceTag: string;
  now?: () => Date;
}): Promise<SyncResult> {
  const inFlight = running.get(deps.store);
  if (inFlight) return inFlight; // one run per store at a time
  const p = run(deps).finally(() => running.delete(deps.store));
  running.set(deps.store, p);
  return p;
}

async function run(deps: { store: Store; graph: GraphClient; deviceTag: string; now?: () => Date }) {
  const ctx: Ctx = { ...deps, now: deps.now ?? (() => new Date()), conflicts: 0, queue: [] };
  try {
    await pull(ctx);
    await push(ctx);
    return { status: 'ok', conflicts: ctx.conflicts } as SyncResult;
  } catch (e) {
    if (e instanceof Offline) return { status: 'offline', conflicts: ctx.conflicts } as SyncResult;
    if (e instanceof Unauthorized) return { status: 'signed-out', conflicts: ctx.conflicts } as SyncResult;
    const message = e instanceof Error ? e.message : String(e);
    return { status: 'error', conflicts: ctx.conflicts, message } as SyncResult;
  }
}

// ---------- pull ----------

async function pull(ctx: Ctx) {
  const { store, graph } = ctx;
  let link = await store.getMeta('deltaLink');
  let res: { items: RemoteItem[]; deltaLink: string };
  try {
    res = await graph.delta(link);
  } catch (e) {
    if (!(e instanceof ResyncRequired) || link === null) throw e;
    await store.setMeta('deltaLink', null);
    link = null;
    res = await graph.delta(null);
  }
  for (const item of res.items) await applyRemote(ctx, item);
  if (link === null) await reconcileFullScan(ctx, res.items);
  await store.setMeta('deltaLink', res.deltaLink); // only after the whole pull succeeded
}

/** A full listing has no deletions: check every known id that it did not list. */
async function reconcileFullScan(ctx: Ctx, items: RemoteItem[]) {
  const seen = new Set(items.map((i) => i.id));
  for (const r of await ctx.store.getAll()) {
    const id = r.driveItemId;
    if (!id || seen.has(id)) continue;
    let item: RemoteItem | null;
    try {
      item = await ctx.graph.getItem(id);
    } catch (e) {
      if (!isNotFound(e)) throw e;
      item = null;
    }
    await applyRemote(ctx, item ?? { id, path: '', eTag: '', cTag: '', deleted: true });
  }
}

const NEEDS_TEXT = new Set<PullAction['kind']>(['create', 'download', 'conflict', 'restoreLocal']);

async function applyRemote(ctx: Ctx, item: RemoteItem) {
  const { store, graph } = ctx;
  for (let attempt = 0; attempt < 3; attempt++) {
    const local = await store.getByDriveId(item.id);
    const kind = decidePull(local, item).kind;
    if (kind === 'noop') return;
    const text = NEEDS_TEXT.has(kind) ? await graph.download(item.id) : '';
    const cur = local ? await store.get(local.localId) : await store.getByDriveId(item.id);
    if (changedSince(local, cur)) continue; // edited meanwhile: decide again on the new state
    await writePull(ctx, kind, cur, item, text);
    return;
  }
  throw new Error(`Note kept changing during sync, will retry: ${item.path || item.id}`);
}

async function writePull(ctx: Ctx, kind: PullAction['kind'], cur: FileRecord | null, item: RemoteItem, text: string) {
  const { store } = ctx;
  if (!cur) {
    // create. A local never-uploaded record with the same path and text is our own upload whose
    // result was never saved (crash): adopt it instead of making a duplicate.
    const key = item.path.toLowerCase();
    const twin = (await store.getAll()).find(
      (r) => !r.deleted && !r.driveItemId && r.path.toLowerCase() === key && r.content === text,
    );
    const base: FileRecord = twin ?? {
      localId: newUlid(), driveItemId: null, path: item.path, content: text, baseContent: null,
      remoteETag: null, remoteCTag: null, dirty: false, pendingRename: null, deleted: false,
    };
    await store.put({ ...takeRemote(base, item, text), path: base.path, driveItemId: item.id });
    return;
  }
  switch (kind) {
    case 'download':
      // A pending local move survives: keep the local path and pendingRename so push renames.
      await store.put({
        ...takeRemote(cur, item, text),
        path: cur.pendingRename ? cur.path : item.path,
        pendingRename: cur.pendingRename,
      });
      return;
    case 'updateMeta':
      await store.put({ ...cur, path: item.path, remoteETag: item.eTag, pendingRename: null });
      return;
    case 'conflict':
      await resolveConflict(ctx, cur, item, text);
      return;
    case 'deleteLocal':
      await store.remove(cur.localId);
      return;
    case 'reuploadAsNew': // edit beats remote delete
      await store.put({
        ...cur, driveItemId: null, remoteETag: null, remoteCTag: null, baseContent: null,
        pendingRename: null, dirty: true,
      });
      return;
    case 'restoreLocal': // remote edit beats local delete
      await store.put(takeRemote(cur, item, text));
      return;
  }
}

