// Deleting a file from its page: it goes at once, and "<What> deleted, Undo" stays for 8 s, also on the
// page the person lands on. Longer than a tick's 5 s: a whole note is more to lose.
import type { FileRecord } from '../model/types';
import { offerUndo, saveOrTell } from '../ui/notice';

export const DELETE_UNDO_MS = 8000;

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** `what`: "note", "song". True once deleted; a failure is told on screen. */
export function removeWithUndo(
  what: string,
  remove: () => Promise<FileRecord>,
  restore: (gone: FileRecord) => Promise<void>,
): Promise<boolean> {
  const name = capital(what);
  return saveOrTell(`${name} not deleted`, async () => {
    const gone = await remove();
    offerUndo(`${name} deleted`, () => void saveOrTell(`${name} not brought back`, () => restore(gone)), DELETE_UNDO_MS);
  });
}
