import type { FileRecord } from '../model/types';
import { NameConflict, PreconditionFailed } from '../graph/GraphClient';
import type { RemoteItem } from '../graph/GraphClient';
import { decidePush } from './decide';
import { type Ctx, fileNameOf, freePath, isNotFound, resolveConflict, takeRemote } from './syncUtil';

export async function push(ctx: Ctx) {
  ctx.queue = (await ctx.store.getAll()).map((r) => r.localId);
  while (ctx.queue.length) await pushOne(ctx, ctx.queue.shift()!);
}

async function pushOne(ctx: Ctx, localId: string) {
  const rec = await ctx.store.get(localId);
  if (!rec) return;
  const actions = decidePush(rec);
  if (actions.length === 0) return;
  if (rec.deleted) return pushDelete(ctx, rec);
  if (!rec.driveItemId) return pushNew(ctx, rec);
  let r: FileRecord | null = rec;
  if (actions.includes('rename')) r = await pushRename(ctx, rec);
  if (r && r.dirty && !r.deleted) await pushContent(ctx, r, false);
}

async function pushDelete(ctx: Ctx, rec: FileRecord) {
  const { store, graph } = ctx;
  const id = rec.driveItemId;
  if (!id) return store.remove(rec.localId);
  let item: RemoteItem | null = null;
  try {
    item = await graph.getItem(id);
  } catch (e) {
    if (!isNotFound(e)) throw e;
  }
  if (item && item.cTag !== rec.remoteCTag) {
    // Edited elsewhere after our pull: the edit wins, restore it locally.
    const text = await graph.download(id);
    const cur = await store.get(rec.localId);
    if (cur && cur.driveItemId === id) await store.put(takeRemote(cur, item, text));
    return;
  }
  if (item) {
    try {
      await graph.remove(id);
    } catch (e) {
      if (!isNotFound(e)) throw e;
    }
  }
  const cur = await store.get(rec.localId);
  if (!cur) return;
  if (cur.deleted) await store.remove(cur.localId);
  else
    await store.put({
      ...cur, driveItemId: null, remoteETag: null, remoteCTag: null, baseContent: null,
      pendingRename: null, dirty: true,
    });
}

async function pushNew(ctx: Ctx, rec: FileRecord) {
  const { store, graph } = ctx;
  const content = rec.content;
  let target = { path: rec.path, n: 1 };
  let item: RemoteItem | null = null;
  for (let tries = 0; !item; tries++) {
    if (tries > 50) throw new Error(`No free name for ${rec.path}`);
    try {
      item = await graph.uploadNew(target.path, content);
    } catch (e) {
      if (!(e instanceof NameConflict)) throw e;
      // Maybe our own earlier upload whose result was never saved: adopt it if identical.
      const existing = await graph.getByPath(target.path);
      if (existing && !(await store.getByDriveId(existing.id)) && (await graph.download(existing.id)) === content) {
        item = existing;
      } else {
        target = await freePath(store, rec.path, rec.localId, target.n + 1);
      }
    }
  }
  const cur = await store.get(rec.localId);
  if (!cur) {
    // Deleted in the UI while uploading (a never-uploaded record is removed outright).
    await graph.remove(item.id);
    return;
  }
  const userMoved = cur.path !== rec.path && cur.path !== item.path;
  await store.put({
    ...cur,
    driveItemId: item.id,
    remoteETag: item.eTag,
    remoteCTag: item.cTag,
    baseContent: content,
    dirty: cur.content !== content,
    path: userMoved ? cur.path : item.path,
    pendingRename: userMoved ? fileNameOf(cur.path) : null,
  });
}

/** Moves the server item to record.path. Returns the re-read record, or null to stop. */
async function pushRename(ctx: Ctx, rec: FileRecord): Promise<FileRecord | null> {
  const { store, graph } = ctx;
  const id = rec.driveItemId!;
  let target = { path: rec.path, n: 1 };
  let item: RemoteItem | null = null;
  for (let tries = 0; !item; tries++) {
    if (tries > 50) throw new Error(`No free name for ${rec.path}`);
    try {
      item = await graph.rename(id, target.path);
    } catch (e) {
      if (!(e instanceof NameConflict)) throw e;
      target = await freePath(store, rec.path, rec.localId, target.n + 1);
    }
  }
  const cur = await store.get(rec.localId);
  if (!cur || cur.driveItemId !== id) return null;
  const userMoved = cur.path !== rec.path && cur.path !== item.path;
  const next: FileRecord = {
    ...cur,
    // A newer eTag is only safe to keep if the remote content is still what we pulled; else the
    // old eTag makes the upload fail with 412 and we detect the conflict.
    remoteETag: item.cTag === cur.remoteCTag ? item.eTag : cur.remoteETag,
    path: userMoved ? cur.path : item.path,
    pendingRename: userMoved ? fileNameOf(cur.path) : null,
  };
  await store.put(next);
  return next;
}

async function pushContent(ctx: Ctx, rec: FileRecord, retried: boolean): Promise<void> {
  const { store, graph } = ctx;
  const id = rec.driveItemId!;
  const content = rec.content;
  let item: RemoteItem;
  try {
    item = await graph.uploadExisting(id, content, rec.remoteETag ?? '');
  } catch (e) {
    if (!(e instanceof PreconditionFailed)) throw e;
    const it = await graph.getItem(id);
    if (it.cTag === rec.remoteCTag) {
      if (retried) throw e; // try again next run
      // Only metadata changed (e.g. renamed elsewhere): take the new name and eTag, retry once.
      const cur = await store.get(rec.localId);
      if (!cur || cur.driveItemId !== id || cur.deleted) return;
      const next = { ...cur, remoteETag: it.eTag, path: cur.pendingRename ? cur.path : it.path };
      await store.put(next);
      if (next.dirty) await pushContent(ctx, next, true);
      return;
    }
    const text = await graph.download(id);
    const cur = await store.get(rec.localId);
    if (!cur || cur.driveItemId !== id || cur.deleted) return; // next run decides again
    await resolveConflict(ctx, cur, it, text);
    return;
  }
  const cur = await store.get(rec.localId);
  if (!cur || cur.driveItemId !== id) return;
  await store.put({
    ...cur,
    remoteETag: item.eTag,
    remoteCTag: item.cTag,
    baseContent: content,
    dirty: cur.content !== content, // edited during the upload: stays dirty
  });
}
