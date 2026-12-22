// While Private is open: the private notes decrypted into a store in memory, so the usual note editor,
// lists and tags work on them unchanged (a nested NotesProvider). Every change there goes back to the
// real store encrypted (private/<id>.md, same local id); a change arriving from the other device is
// decrypted into the copy. The real store, and so OneDrive, never holds readable text. close() saves
// what is still waiting and empties the copy.
import { createFileIndex } from '../data/fileIndex';
import { forgetHeaders, parseNote } from '../model/note';
import type { FileRecord } from '../model/types';
import { createNotesService } from '../notes/notesService';
import { createMemoryStore } from '../store';
import type { Store } from '../store/types';
import { PRIVATE_DIR, decryptText, encryptText, makePrivateFile, readPrivateFile } from './vaultCrypto';
import { saveOrTell } from '../ui/notice';

export type PrivateMirror = Awaited<ReturnType<typeof openPrivateMirror>>;

const isPrivate = (r: FileRecord) => r.path.startsWith(`${PRIVATE_DIR}/`);

function blank(localId: string, path: string): FileRecord {
  return {
    localId,
    driveItemId: null,
    path,
    content: '',
    baseContent: null,
    remoteETag: null,
    remoteCTag: null,
    dirty: false,
    pendingRename: null,
    deleted: false,
  };
}

export async function openPrivateMirror(real: Store, key: CryptoKey, deviceTag: string) {
  const copy = createMemoryStore();
  const seenReal = new Map<string, string>(); // local id -> the encrypted file last read or written
  const seenCopy = new Map<string, string>(); // local id -> the decrypted text that file holds
  let queue: Promise<void> = Promise.resolve();
  let open = true;
  const run = (job: () => Promise<void>) => {
    queue = queue.then(job).catch((e) => console.warn('Private: saving failed', e));
    return queue;
  };

  // The other device's changes (or the first load): decrypt into the copy.
  async function pull() {
    const live = new Set<string>();
    for (const r of await real.getAll()) {
      if (!isPrivate(r) || r.deleted) continue;
      live.add(r.localId);
      if (seenReal.get(r.localId) === r.content) continue;
      const file = readPrivateFile(r.content);
      if (!file) continue;
      let text: string;
      try {
        text = await decryptText(key, file.data);
      } catch {
        continue; // not readable with this key: left alone, never overwritten
      }
      seenReal.set(r.localId, r.content);
      seenCopy.set(r.localId, text);
      const old = await copy.get(r.localId);
      if (old?.content !== text) await copy.put({ ...(old ?? blank(r.localId, `notes/${r.localId}.md`)), content: text, deleted: false });
    }
    // Deleted on the other device: gone from the copy too.
    for (const id of [...seenCopy.keys()]) {
      if (live.has(id)) continue;
      seenCopy.delete(id);
      seenReal.delete(id);
      if (await copy.get(id)) await copy.remove(id);
    }
  }

  async function removeReal(id: string) {
    const r = await real.get(id);
    if (!r || r.deleted) return;
    if (r.driveItemId === null) await real.remove(id);
    else await real.put({ ...r, deleted: true });
  }

  // Changes made in the copy: encrypt them into the real store.
  async function push() {
    for (const c of await copy.getAll()) {
      if (c.deleted) {
        await removeReal(c.localId);
        seenCopy.delete(c.localId);
        seenReal.delete(c.localId);
        await copy.remove(c.localId);
        continue;
      }
      if (seenCopy.get(c.localId) === c.content) continue;
      const folder = parseNote(c.content).extra.folder;
      const content = makePrivateFile(typeof folder === 'string' ? folder : '', await encryptText(key, c.content));
      const r = await real.get(c.localId);
      const rec =
        // A deleted one whose text is back (Undo) is the same file again, not a second one.
        r
          ? { ...r, content, dirty: true, deleted: false }
          : { ...blank(c.localId, `${PRIVATE_DIR}/${c.localId}.md`), content, dirty: true };
      await real.put(rec);
      // Only once written: a save that failed is tried again.
      seenCopy.set(c.localId, c.content);
      seenReal.set(c.localId, content);
    }
    // Removed from the copy outright (a note never synced): remove it for real.
    for (const id of [...seenCopy.keys()]) {
      if (await copy.get(id)) continue;
      seenCopy.delete(id);
      seenReal.delete(id);
      await removeReal(id);
    }
  }

  await run(pull);
  const offReal = real.subscribe(() => {
    if (open) void run(pull);
  });
  const offCopy = copy.subscribe(() => {
    if (open) void run(() => saveOrTell('Private note not saved', push).then(() => undefined));
  });

  const service = createNotesService(copy, deviceTag);
  const index = createFileIndex(copy);

  return {
    store: copy,
    service,
    index,
    /** Resolves once every change so far has been written (tests, and before closing). */
    settled: async () => {
      await new Promise((r) => setTimeout(r, 0));
      await queue;
    },
    async close() {
      // A moment for the editor's last save (it saves as the page closes on Lock).
      await new Promise((r) => setTimeout(r, 250));
      await run(push);
      open = false;
      offReal();
      offCopy();
      for (const r of await copy.getAll()) await copy.remove(r.localId);
      seenCopy.clear();
      seenReal.clear();
      forgetHeaders();
    },
  };
}
