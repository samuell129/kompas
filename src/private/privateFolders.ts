// A folder's notes between plain and private (docs/mockups/folders.png): Make private encrypts each of its
// notes into private/ and deletes the plain note; Make plain (and deleting a private folder) decrypts them
// back into ordinary notes. Always the new file first, then the old one goes, so a stop halfway never
// loses a note (at worst it is there twice).
import { newUlid, parseNote, serializeNote } from '../model/note';
import type { FileRecord } from '../model/types';
import type { NotesService } from '../notes/NotesContext';
import type { Store } from '../store/types';
import { PRIVATE_DIR, decryptText, encryptText, makePrivateFile, readPrivateFile } from './vaultCrypto';

const live = async (store: Store) => (await store.getAll()).filter((r) => !r.deleted);

/** How many private notes each folder has (readable without the password: only the folder is plain). */
export function privateCounts(records: FileRecord[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const r of records) {
    if (r.deleted || !r.path.startsWith(`${PRIVATE_DIR}/`)) continue;
    const f = readPrivateFile(r.content)?.folder;
    if (f) out[f] = (out[f] ?? 0) + 1;
  }
  return out;
}

/** Encrypts every plain note of the folder; returns how many. */
export async function makeFolderPrivate(store: Store, service: NotesService, key: CryptoKey, folder: string): Promise<number> {
  const notes = (await live(store)).filter((r) => r.path.startsWith('notes/') && parseNote(r.content).extra.folder === folder);
  for (const seen of notes) {
    const r = await store.get(seen.localId); // as the database has it now (a sync may have written it)
    if (!r || r.deleted) continue;
    const localId = newUlid();
    await store.put({
      localId,
      driveItemId: null,
      path: `${PRIVATE_DIR}/${localId}.md`,
      content: makePrivateFile(folder, await encryptText(key, r.content)),
      baseContent: null,
      remoteETag: null,
      remoteCTag: null,
      dirty: true,
      pendingRename: null,
      deleted: false,
    });
    await service.deleteFile(r.localId);
  }
  return notes.length;
}

/** Decrypts every private note of the folder back into an ordinary note, in the folder or (false) in none. */
export async function folderNotesToPlain(
  store: Store,
  service: NotesService,
  key: CryptoKey,
  folder: string,
  keepFolder: boolean,
): Promise<number> {
  const files = (await live(store)).filter((r) => r.path.startsWith(`${PRIVATE_DIR}/`) && readPrivateFile(r.content)?.folder === folder);
  for (const { localId } of files) {
    const r = await store.get(localId); // as the database has it now (a sync may have written it)
    if (!r || r.deleted || !readPrivateFile(r.content)) continue;
    const p = parseNote(await decryptText(key, readPrivateFile(r.content)!.data));
    if (!keepFolder) delete p.extra.folder;
    const rec = await service.createNote();
    await store.put({ ...rec, content: serializeNote(p), dirty: true });
    await service.applyTitleRename(rec.localId);
    if (r.driveItemId === null) await store.remove(r.localId);
    else await store.put({ ...r, deleted: true });
  }
  return files.length;
}
