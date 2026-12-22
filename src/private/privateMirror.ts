// While Private is open: the private notes decrypted into a store in memory, so the usual note editor,
// lists and tags work on them unchanged (a nested NotesProvider). Every change there goes back to the
// real store encrypted (private/<id>.md, same local id); a change arriving from the other device is
// decrypted into the copy. The real store, and so OneDrive, never holds readable text. close() saves
// what is still waiting and empties the copy; a save that fails waits encrypted, also after the lock,
// for Try again. When a note was changed here and on the other device, the text from here becomes a
// second private note, a conflict copy by its file name (the real file's header can't say more).
import { createFileIndex } from '../data/fileIndex';
import { forgetHeaders, newUlid, parseNote } from '../model/note';
import type { FileRecord } from '../model/types';
import { createNotesService } from '../notes/notesService';
import { createMemoryStore } from '../store';
import { withStoreLock } from '../store/lock';
import type { Store } from '../store/types';
import { makeConflictCopy } from '../sync/decide';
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

/** The path of the note that a conflict copy was made from, or null for any other file. */
const copiedFrom = (path: string): string | null => {
  const m = /^(.*) \(conflict [^)]*\)(-\d+)?\.md$/i.exec(path);
  return m && `${m[1]}.md`;
};

/** A private note's text on its way to the real store: encrypted, with the file it was typed over. */
interface Waiting {
  content: string;
  over: string | undefined;
}

export async function openPrivateMirror(real: Store, key: CryptoKey, deviceTag: string) {
  const copy = createMemoryStore();
  const seenReal = new Map<string, string>(); // local id -> the encrypted file last read or written
  const seenCopy = new Map<string, string>(); // local id -> the decrypted text that was read or sent to be written
  const paths = new Map<string, string>(); // local id -> the real file's path
  const waiting = new Map<string, Waiting>(); // kept until written, also after close()
  let queue: Promise<void> = Promise.resolve();
  let open = true;
  const run = (job: () => Promise<void>) => {
    queue = queue.then(job).catch((e) => console.warn('Private: saving failed', e));
    return queue;
  };

  const encrypted = async (text: string) => {
    const folder = parseNote(text).extra.folder;
    return makePrivateFile(typeof folder === 'string' ? folder : '', await encryptText(key, text));
  };

  // The other device's changes (or the first load): decrypt into the copy.
  async function pull() {
    const live = new Set<string>();
    for (const r of await real.getAll()) {
      if (!isPrivate(r) || r.deleted) continue;
      live.add(r.localId);
      paths.set(r.localId, r.path);
      if (seenReal.get(r.localId) === r.content) continue;
      const file = readPrivateFile(r.content);
      if (!file) continue;
      let text: string;
      try {
        text = await decryptText(key, file.data);
      } catch {
        continue; // not readable with this key: left alone, never overwritten
      }
      // Typed here and not sent yet: that text goes to a second note before theirs takes its place.
      const unsent = await withStoreLock(copy, async () => {
        const old = await copy.get(r.localId);
        const before = seenCopy.get(r.localId);
        seenReal.set(r.localId, r.content);
        seenCopy.set(r.localId, text);
        if (old?.content !== text) await copy.put({ ...(old ?? blank(r.localId, `notes/${r.localId}.md`)), content: text, deleted: false });
        return old && !old.deleted && before !== undefined && old.content !== before && old.content !== text ? old.content : null;
      });
      if (unsent !== null) await keepSecond(r.path, await encrypted(unsent));
    }
    // Deleted on the other device: gone from the copy too.
    for (const id of [...seenCopy.keys()]) {
      if (live.has(id) || waiting.has(id)) continue;
      seenCopy.delete(id);
      seenReal.delete(id);
      paths.delete(id);
      if (await copy.get(id)) await copy.remove(id);
    }
  }

  /** The text as a private note of its own beside the file at `path`. */
  async function keepSecond(path: string, content: string) {
    const id = newUlid();
    waiting.set(id, { content, over: undefined });
    await saveOrTell('Private note not saved', () => writeSecond(id, path), { key: `private:${id}` });
  }
  const writeSecond = (id: string, path: string) =>
    withStoreLock(real, async () => {
      const w = waiting.get(id);
      if (!w) return;
      const base = makeConflictCopy(w.content, path, deviceTag, new Date()).path.replace(/\.md$/i, '');
      const taken = new Set((await real.getAll()).map((r) => r.path.toLowerCase()));
      let free = `${base}.md`;
      for (let n = 2; taken.has(free.toLowerCase()); n++) free = `${base}-${n}.md`;
      await real.put({ ...blank(id, free), content: w.content, dirty: true });
      waiting.delete(id);
    });

  /** Writes what waits for this note; needs nothing of the open copy, so it also works after a lock. */
  const writeReal = async (id: string) => {
    let second: { path: string; content: string } | null = null;
    await withStoreLock(real, async () => {
      const w = waiting.get(id);
      if (!w) return;
      const r = await real.get(id);
      if (r && !r.deleted && w.over !== undefined && r.content !== w.over) {
        second = { path: r.path, content: w.content }; // theirs arrived meanwhile and stays as it is
        waiting.delete(id);
        return;
      }
      const path = r?.path ?? `${PRIVATE_DIR}/${id}.md`;
      // A deleted one whose text is back (Undo) is the same file again, not a second one.
      await real.put(
        r ? { ...r, content: w.content, dirty: true, deleted: false } : { ...blank(id, path), content: w.content, dirty: true },
      );
      paths.set(id, path);
      seenReal.set(id, w.content);
      const newer = waiting.get(id);
      if (newer === w) waiting.delete(id);
      else if (newer) newer.over = w.content;
    });
    if (second) await keepSecond((second as { path: string }).path, (second as { content: string }).content);
  };

  /** Deletes the real file, unless the other device changed it since it was last read here. */
  const removeReal = (id: string, seen: string | undefined) =>
    withStoreLock(real, async () => {
      const r = await real.get(id);
      if (!r || r.deleted) return;
      if (seen !== undefined && r.content !== seen) return;
      if (r.driveItemId === null) await real.remove(id);
      else await real.put({ ...r, deleted: true });
    });

  const forget = async (id: string) => {
    const seen = seenReal.get(id);
    seenCopy.delete(id);
    seenReal.delete(id);
    paths.delete(id);
    waiting.delete(id);
    await saveOrTell('Private note not deleted', () => removeReal(id, seen), { key: `private:${id}` });
  };

  // Changes made in the copy: encrypt them into the real store.
  async function push() {
    for (const c of await copy.getAll()) {
      if (c.deleted) {
        await forget(c.localId);
        await copy.remove(c.localId);
        continue;
      }
      if (seenCopy.get(c.localId) === c.content) continue;
      const content = await encrypted(c.content);
      const before = waiting.get(c.localId);
      waiting.set(c.localId, { content, over: before ? before.over : seenReal.get(c.localId) });
      seenCopy.set(c.localId, c.content);
      await saveOrTell('Private note not saved', () => writeReal(c.localId), { key: `private:${c.localId}` });
    }
    // Removed from the copy outright (a note never synced): remove it for real.
    for (const id of [...seenCopy.keys()]) if (!(await copy.get(id))) await forget(id);
  }

  await run(pull);
  const offReal = real.subscribe(() => {
    if (open) void run(pull);
  });
  const offCopy = copy.subscribe(() => {
    if (open) void run(push);
  });

  const service = createNotesService(copy, deviceTag);
  const index = createFileIndex(copy);

  return {
    store: copy,
    service,
    index,
    /** A second version of another note here (both devices changed it); false once that other one is gone. */
    isConflictCopy: (localId: string): boolean => {
      const from = copiedFrom(paths.get(localId) ?? '')?.toLowerCase();
      return !!from && [...paths.values()].some((p) => p.toLowerCase() === from);
    },
    /** Resolves once every change so far has been written (tests, and before closing). */
    settled: async () => {
      await new Promise((r) => setTimeout(r, 0));
      await queue;
    },
    async close() {
      // A moment for the editor's last save (it saves as the page closes on Lock).
      await new Promise((r) => setTimeout(r, 250));
      // No more news from either side: from here a note that leaves the copy is not a deleted one.
      open = false;
      offReal();
      offCopy();
      await run(push);
      for (const r of await copy.getAll()) await copy.remove(r.localId);
      seenCopy.clear();
      forgetHeaders();
    },
  };
}
