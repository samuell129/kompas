// The files folders of deleted tasks and projects. A deleted task can still come back: when it was edited
// on the other device meanwhile, the edit wins. So its folder is only noted here, and goes to OneDrive's
// recycle bin after the sync that deleted the task itself.
import { splitFrontmatter } from '../model/note';
import type { FileRecord } from '../model/types';
import { withStoreLock } from '../store/lock';
import type { Store } from '../store/types';
import { filesFolder, filesOf } from './attachments';

interface Owed {
  localId: string;
  folder: string;
  /** Not before this time (ms): until then the delete can be undone, and the task needs its files again. */
  after?: number;
}

const read = async (store: Store): Promise<Owed[]> => {
  try {
    const v = JSON.parse((await store.getMeta('owedFolders')) ?? '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
};
const change = (store: Store, fn: (list: Owed[]) => Owed[]) =>
  withStoreLock(store, async () => {
    const next = fn(await read(store));
    await store.setMeta('owedFolders', next.length ? JSON.stringify(next) : null);
  });

export const oweFolder = (store: Store, gone: FileRecord, folder: string, after?: number): Promise<void> =>
  change(store, (list) => [...list.filter((x) => x.folder !== folder), { localId: gone.localId, folder, after }]);

/** After a task or project was deleted, with the file it was: its files folder is to go too. */
export async function forgetFiles(store: Store, owner: 'tasks' | 'projects', id: string, gone: FileRecord, after?: number): Promise<void> {
  if (filesOf(splitFrontmatter(gone.content)?.fields ?? {}).length) await oweFolder(store, gone, filesFolder(owner, id), after);
}

/** Deletes the folders whose task or project is gone for good. Call after a sync that went well. */
export async function settleFolders(store: Store, client: { remove(path: string): Promise<unknown> }): Promise<void> {
  const owed = await read(store);
  if (!owed.length) return;
  const all = await store.getAll();
  for (const o of owed) {
    if (o.after && Date.now() < o.after) continue;
    const id = o.folder.slice(o.folder.lastIndexOf('/') + 1);
    const back = all.some((r) => !r.deleted && (r.localId === o.localId || splitFrontmatter(r.content)?.fields.id === id));
    if (!back && all.some((r) => r.localId === o.localId)) continue; // OneDrive still has it
    try {
      if (!back) await client.remove(o.folder);
      await change(store, (list) => list.filter((x) => x.folder !== o.folder));
    } catch (e) {
      console.warn('Files of a deleted item not deleted yet, will retry', e);
    }
  }
}
