import type { FileRecord } from '../model/types';

// themeMode, wall*, wall*Photo: appearance, per device (never synced).
export type MetaKey =
  | 'deltaLink'
  | 'deviceTag'
  | 'accountId'
  | 'owedFolders' // files folders of deleted tasks, to go once OneDrive deleted the task (files/owedFolders.ts)
  | 'themeMode'
  | 'wallLight'
  | 'wallDark'
  | 'wallLightPhoto'
  | 'wallDarkPhoto';

export interface Store {
  getAll(): Promise<FileRecord[]>; // includes deleted
  get(localId: string): Promise<FileRecord | null>;
  getByDriveId(id: string): Promise<FileRecord | null>;
  /** `soon`: one of many in a row (a first sync), so the listeners hear about them together. */
  put(r: FileRecord, soon?: boolean): Promise<void>;
  remove(localId: string): Promise<void>;
  getMeta(key: MetaKey): Promise<string | null>;
  setMeta(key: MetaKey, value: string | null): Promise<void>;
  subscribe(listener: () => void): () => void; // fires after put/remove
}

const SOON_MS = 300;

export function createEmitter() {
  const listeners = new Set<() => void>();
  let waiting: ReturnType<typeof setTimeout> | null = null;
  const emit = () => {
    if (waiting) clearTimeout(waiting);
    waiting = null;
    [...listeners].forEach((l) => l());
  };
  return {
    subscribe(l: () => void) {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
    /** `soon`: within SOON_MS, once for every change until then. */
    emit(soon = false) {
      if (soon) waiting ??= setTimeout(emit, SOON_MS);
      else emit();
    },
  };
}
