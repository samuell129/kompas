import type { FileRecord } from '../model/types';
import { NameConflict, NotFound, PreconditionFailed } from '../graph/GraphClient';
import type { RemoteItem } from '../graph/GraphClient';
import { withStoreLock } from '../store/lock';
import { isFixedPath } from '../model/paths';
import { decidePush, makeConflictCopy } from './decide';
import { parseNote } from '../model/note';
import { mergeNote } from './merge';
import { applyRemote } from './syncPull';
import { type Ctx, adoptFixed, fileNameOf, freePath, goneItem, noteError, resolveConflict, takeRemote } from './syncUtil';

// Network calls happen outside the lock; each "re-read -> check -> write" runs in withStoreLock.

export async function push(ctx: Ctx) {
  ctx.queue = (await ctx.store.getAll()).map((r) => r.localId);
  while (ctx.queue.length) await pushOne(ctx, ctx.queue.shift()!);
}

async function pushOne(ctx: Ctx, localId: string) {
  const rec = await ctx.store.get(localId);
  if (!rec) return;
  try {
    await pushRecord(ctx, rec);
  } catch (e) {
    if (e instanceof NotFound && rec.driveItemId && !ctx.requeued.has(localId)) {
      // The remote item vanished (deleted, no longer .md, moved out): handle it as a remote
      // deletion (dirty -> re-upload as new, clean -> delete locally), then push it again.
      ctx.requeued.add(localId);
      try {
        await applyRemote(ctx, goneItem(rec.driveItemId));
        ctx.queue.push(localId);
      } catch (e2) {
        noteError(ctx, e2);
      }
      return;
    }
    noteError(ctx, e); // one odd record must not block the others
  }
}

async function pushRecord(ctx: Ctx, rec: FileRecord) {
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
  if (!id) {
    await withStoreLock(store, async () => {
      const cur = await store.get(rec.localId);
      if (cur && cur.deleted && !cur.driveItemId) await store.remove(cur.localId);
    });
    return;
  }
  let item: RemoteItem | null = null;
  try {
    item = await graph.getItem(id);
  } catch (e) {
    if (!(e instanceof NotFound)) throw e;
  }
  if (item && item.cTag !== rec.remoteCTag) {
    // Edited elsewhere after our pull: the edit wins, restore it locally.
    const text = await graph.download(id);
    const remote = item;
    await withStoreLock(store, async () => {
      const cur = await store.get(rec.localId);
      if (!cur || cur.driveItemId !== id) return;
      if (cur.deleted) await store.put(takeRemote(cur, remote, text));
      else await resolveConflict(ctx, cur, remote, text); // Undo meanwhile, and perhaps typed on: both stay
    });
    return;
  }
  if (item) {
    try {
      await graph.remove(id);
    } catch (e) {
      if (!(e instanceof NotFound)) throw e;
    }
  }
  await withStoreLock(store, async () => {
    const cur = await store.get(rec.localId);
    if (!cur) return;
    if (cur.deleted) await store.remove(cur.localId);
    else
      await store.put({
        ...cur,
        driveItemId: null,
        remoteETag: null,
        remoteCTag: null,
        baseContent: null,
        pendingRename: null,
        dirty: true,
      });
  });
}

async function pushNew(ctx: Ctx, rec: FileRecord) {
  const { store, graph } = ctx;
  const content = rec.content;
  let target = { path: rec.path, n: 1 };
  let found: RemoteItem | null = null;
  for (let tries = 0; !found; tries++) {
    if (tries > 50) throw new Error(`No free name for ${rec.path}`);
    try {
      found = await graph.uploadNew(target.path, content);
    } catch (e) {
      if (!(e instanceof NameConflict)) throw e;
      // A day or settings file the other device created first: merge into it, never "-2".
      if (isFixedPath(rec.path)) return mergeIntoExisting(ctx, rec);
      // Maybe our own earlier upload whose result was never saved: adopt it if identical.
      const existing = await graph.getByPath(target.path);
      const text =
        existing && !(await store.getByDriveId(existing.id))
          ? await graph.download(existing.id).catch((e2) => {
              if (e2 instanceof NotFound) return null; // gone meanwhile: not ours to adopt
              throw e2;
            })
          : null;
      if (existing && text === content) {
        found = existing;
      } else {
        target = await freePath(store, rec.path, rec.localId, target.n + 1);
      }
    }
  }
  const item = found;
  const orphan = await withStoreLock(store, async () => {
    const cur = await store.get(rec.localId);
    if (!cur) return true;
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
    return false;
  });
  // Deleted in the UI while uploading (a never-uploaded record is removed outright).
  if (orphan) await graph.remove(item.id);
}

/**
 * Uploading a fixed-path file found the name taken. The remote file is either still unknown here
 * (merge ours into it and adopt it) or already belongs to another local record (merge ours into
 * that record and drop this one). A real clash keeps our text as a conflict copy.
 */
async function mergeIntoExisting(ctx: Ctx, rec: FileRecord) {
  const { store, graph } = ctx;
  const existing = await graph.getByPath(rec.path);
  if (!existing) throw new Error(`Name taken but no file found: ${rec.path}`); // next run tries again
  const owner = await store.getByDriveId(existing.id);
  const text = owner ? null : await graph.download(existing.id);
  await withStoreLock(store, async () => {
    const cur = await store.get(rec.localId);
    if (!cur || cur.deleted || cur.driveItemId) return; // changed meanwhile: next run decides again
    if (text !== null) {
      await adoptFixed(ctx, cur, existing, text);
      return;
    }
    const other = await store.get(owner!.localId);
    if (!other || other.deleted) return;
    const merged = mergeNote(null, cur.content, other.content);
    if (merged.ok) {
      await store.put({ ...other, content: merged.content, dirty: other.dirty || merged.content !== other.content });
      await store.remove(cur.localId);
      ctx.queue.push(other.localId);
      return;
    }
    const { clash } = merged;
    const c = makeConflictCopy(clash?.mine ?? cur.content, cur.path, ctx.deviceTag, ctx.now(), parseNote(other.content).id, clash?.fields);
    await store.put({ ...cur, path: (await freePath(store, c.path, cur.localId)).path, content: c.content });
    if (clash && clash.content !== other.content) {
      await store.put({ ...other, content: clash.content, dirty: true });
      ctx.queue.push(other.localId);
    }
    ctx.conflicts++;
    ctx.queue.push(cur.localId);
  });
}

/** Moves the server item to record.path. Returns the re-read record, or null to stop. */
async function pushRename(ctx: Ctx, rec: FileRecord): Promise<FileRecord | null> {
  const { store, graph } = ctx;
  const id = rec.driveItemId!;
  let target = { path: rec.path, n: 1 };
  let found: RemoteItem | null = null;
  for (let tries = 0; !found; tries++) {
    if (tries > 50) throw new Error(`No free name for ${rec.path}`);
    try {
      found = await graph.rename(id, target.path);
    } catch (e) {
      if (!(e instanceof NameConflict)) throw e;
      target = await freePath(store, rec.path, rec.localId, target.n + 1);
    }
  }
  const item = found;
  return withStoreLock(store, async () => {
    const cur = await store.get(rec.localId);
    if (!cur || cur.driveItemId !== id) return null;
    const userMoved = cur.path !== rec.path && cur.path !== item.path;
    const next: FileRecord = {
      ...cur,
      // A newer eTag is only safe to keep if the remote content is still what we pulled; else
      // the old eTag makes the upload fail with 412 and we detect the conflict.
      remoteETag: item.cTag === cur.remoteCTag ? item.eTag : cur.remoteETag,
      path: userMoved ? cur.path : item.path,
      pendingRename: userMoved ? fileNameOf(cur.path) : null,
    };
    await store.put(next);
    return next;
  });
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
    const it = await graph.getItem(id); // NotFound -> pushOne treats it as a remote deletion
    if (it.cTag === rec.remoteCTag) {
      if (retried) throw e; // try again next run
      // Only metadata changed (e.g. renamed elsewhere): take the new name and eTag, retry once.
      const next = await withStoreLock(store, async () => {
        const cur = await store.get(rec.localId);
        if (!cur || cur.driveItemId !== id || cur.deleted) return null;
        const n = { ...cur, remoteETag: it.eTag, path: cur.pendingRename ? cur.path : it.path };
        await store.put(n);
        return n;
      });
      if (next && next.dirty) await pushContent(ctx, next, true);
      return;
    }
    const text = await graph.download(id);
    await withStoreLock(store, async () => {
      const cur = await store.get(rec.localId);
      if (!cur || cur.driveItemId !== id || cur.deleted) return; // next run decides again
      await resolveConflict(ctx, cur, it, text);
    });
    return;
  }
  await withStoreLock(store, async () => {
    const cur = await store.get(rec.localId);
    if (!cur || cur.driveItemId !== id) return;
    await store.put({
      ...cur,
      remoteETag: item.eTag,
      remoteCTag: item.cTag,
      baseContent: content,
      dirty: cur.content !== content, // edited during the upload: stays dirty
    });
  });
}
