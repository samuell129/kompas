// Undo of a delete. `gone` is the file as it was just before.
import type { Store } from '../store/types';
import { newUlid } from './note';
import { uniqueName } from './naming';
import type { FileRecord } from './types';

/** Call inside the store's lock. */
export async function restoreFile(store: Store, gone: FileRecord): Promise<void> {
  const cur = await store.get(gone.localId);
  if (cur && !cur.deleted) return; // already back
  const taken = new Set((await store.getAll()).filter((r) => !r.deleted).map((r) => r.path));
  const path = gone.path.toLowerCase();
  const clash = [...taken].some((p) => p.toLowerCase() === path);
  if (!clash && cur) {
    await store.put({ ...cur, deleted: false }); // sync has not deleted it in OneDrive yet
    return;
  }
  if (!clash && gone.driveItemId === null) {
    await store.put(gone); // it was never uploaded
    return;
  }
  // Deleted in OneDrive already, or its name is taken: a new file with the same text and id.
  const cut = gone.path.lastIndexOf('/');
  await store.put({
    ...gone,
    localId: cur ? newUlid() : gone.localId,
    path: clash ? uniqueName(gone.path.slice(0, cut), gone.path.slice(cut + 1).replace(/\.md$/i, ''), taken) : gone.path,
    driveItemId: null,
    baseContent: null,
    remoteETag: null,
    remoteCTag: null,
    pendingRename: null,
    dirty: true,
    deleted: false,
  });
}
