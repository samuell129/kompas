// Private, open or locked, for the screens: unlocking opens the decrypted copy (privateMirror) over the
// app's real store; locking (Lock now, 5 minutes without use, a hidden page) closes it. One copy for the
// whole app, so every private folder opens with the one password.
import { useEffect, useState, useSyncExternalStore } from 'react';
import type { FileRecord } from '../model/types';
import { useNotesDeviceTag, useNotesStore } from '../notes/NotesContext';
import type { Store } from '../store/types';
import { openPrivateMirror, type PrivateMirror } from './privateMirror';
import { lockVault, onVaultChange, unlockVault, vaultKey } from './vaultSession';
import { PRIVATE_DIR } from './vaultCrypto';
import { clearUndo } from '../ui/notice';

let mirror: PrivateMirror | null = null;
const listeners = new Set<() => void>();
const tell = () => [...listeners].forEach((l) => l());

onVaultChange(() => {
  if (vaultKey() || !mirror) return;
  const m = mirror;
  mirror = null;
  clearUndo(); // a deleted private note can't come back into a closed copy
  tell();
  void m.close();
});

/** Opens Private with an unlocked key (from the password or the recovery key). */
export async function openPrivate(real: Store, key: CryptoKey, deviceTag: string): Promise<void> {
  if (mirror) return;
  const m = await openPrivateMirror(real, key, deviceTag);
  if (mirror) return m.close(); // opened twice at once: the first one stays
  unlockVault(key);
  if (!vaultKey()) return m.close(); // the page was hidden meanwhile: Private stays locked
  mirror = m;
  tell();
}

export const lockPrivate = () => lockVault();
export const privateMirror = () => mirror;

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

/** The open copy, or null while Private is locked; re-renders on unlock and lock. */
export const usePrivateMirror = (): PrivateMirror | null => useSyncExternalStore(subscribe, privateMirror, privateMirror);

/** Opens Private with a key, from a component inside the app's NotesProvider. */
export function useOpenPrivate() {
  const store = useNotesStore();
  const tag = useNotesDeviceTag();
  return (key: CryptoKey) => openPrivate(store, key, tag);
}

/** Every live private file in the real store (scrambled; only their folders can be read). */
export function usePrivateFiles(): FileRecord[] {
  const store = useNotesStore();
  const [files, setFiles] = useState<FileRecord[]>([]);
  useEffect(() => {
    let alive = true;
    const load = async () => {
      const all = await store.getAll();
      if (alive) setFiles(all.filter((r) => !r.deleted && r.path.startsWith(`${PRIVATE_DIR}/`)));
    };
    void load();
    const off = store.subscribe(load);
    return () => {
      alive = false;
      off();
    };
  }, [store]);
  return files;
}

/** The open copy's notes (decrypted), live; empty while locked. */
export function usePrivateNotes(): FileRecord[] {
  const m = usePrivateMirror();
  const [state, setState] = useState<{ m: PrivateMirror; notes: FileRecord[] } | null>(null);
  useEffect(() => {
    if (!m) return;
    let alive = true;
    const load = async () => {
      const all = await m.store.getAll();
      if (alive) setState({ m, notes: all.filter((r) => !r.deleted) });
    };
    void load();
    const off = m.store.subscribe(load);
    return () => {
      alive = false;
      off();
    };
  }, [m]);
  return m && state?.m === m ? state.notes : EMPTY;
}

const EMPTY: FileRecord[] = [];
