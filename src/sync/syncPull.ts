import type { FileRecord } from '../model/types';
import { NotFound, ResyncRequired } from '../graph/GraphClient';
import type { RemoteItem } from '../graph/GraphClient';
import { withStoreLock } from '../store/lock';
import { newUlid } from '../model/note';
import { decidePull, type PullAction } from './decide';
import { isFixedPath } from '../model/paths';
import { type Ctx, adoptFixed, changedSince, goneItem, noteError, resolveConflict, takeRemote } from './syncUtil';

export async function pull(ctx: Ctx) {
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
  // A failing delta item aborts the pull: skipping it and saving the link would lose that change.
  for (const item of res.items) await applyRemote(ctx, item);
  if (link === null) await reconcileFullScan(ctx, res.items);
  await store.setMeta('deltaLink', res.deltaLink); // only after the pull (per-record errors aside)
}

/** A full listing has no deletions: check every known id that it did not list. */
async function reconcileFullScan(ctx: Ctx, items: RemoteItem[]) {
  const seen = new Set(items.map((i) => i.id));
  for (const r of await ctx.store.getAll()) {
    const id = r.driveItemId;
    if (!id || seen.has(id)) continue;
    try {
      let item: RemoteItem;
      try {
        item = await ctx.graph.getItem(id);
      } catch (e) {
        if (!(e instanceof NotFound)) throw e;
        item = goneItem(id); // deleted, no longer .md, or moved out: a remote deletion
      }
      await applyRemote(ctx, item);
    } catch (e) {
      noteError(ctx, e); // one odd item must not block the others
    }
  }
}

const NEEDS_TEXT = new Set<PullAction['kind']>(['create', 'download', 'conflict', 'restoreLocal']);

/** Applies one remote item. Network outside the lock; re-read + decide + write inside it. */
export async function applyRemote(ctx: Ctx, item: RemoteItem) {
  const { store, graph } = ctx;
  for (let attempt = 0; attempt < 3; attempt++) {
    const local = await store.getByDriveId(item.id);
    const kind = decidePull(local, item).kind;
    if (kind === 'noop') return;
    const text = NEEDS_TEXT.has(kind) ? await graph.download(item.id) : '';
    const done = await withStoreLock(store, async () => {
      const cur = local ? await store.get(local.localId) : await store.getByDriveId(item.id);
      if (changedSince(local, cur)) return false; // edited meanwhile: decide again
      await writePull(ctx, kind, cur, item, text);
      return true;
    });
    if (done) return;
  }
  throw new Error(`Note kept changing during sync, will retry: ${item.path || item.id}`);
}

// Runs inside the store lock: store calls only, no Graph calls, no nested lock.
async function writePull(ctx: Ctx, kind: PullAction['kind'], cur: FileRecord | null, item: RemoteItem, text: string) {
  const { store } = ctx;
  if (!cur) {
    // create. A local never-uploaded record with the same path and text is our own upload whose
    // result was never saved (crash): adopt it instead of making a duplicate.
    const key = item.path.toLowerCase();
    const seen = (await store.getAll()).filter((r) => r.path.toLowerCase() === key);
    // As the database has them now: another window may just have written one.
    const samePath = (await Promise.all(seen.map((r) => store.get(r.localId)))).filter(
      (r): r is FileRecord => !!r && !r.deleted && !r.driveItemId && r.path.toLowerCase() === key,
    );
    const twin = samePath.find((r) => r.content === text);
    // A day or settings file this device also created, with other content: one file, merged (spec 5.1).
    if (!twin && samePath.length > 0 && isFixedPath(item.path)) {
      await adoptFixed(ctx, samePath[0], item, text);
      return;
    }
    const base: FileRecord = twin ?? {
      localId: newUlid(),
      driveItemId: null,
      path: item.path,
      content: text,
      baseContent: null,
      remoteETag: null,
      remoteCTag: null,
      dirty: false,
      pendingRename: null,
      deleted: false,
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
        ...cur,
        driveItemId: null,
        remoteETag: null,
        remoteCTag: null,
        baseContent: null,
        pendingRename: null,
        dirty: true,
      });
      return;
    case 'restoreLocal': // remote edit beats local delete
      await store.put(takeRemote(cur, item, text));
      return;
  }
}
