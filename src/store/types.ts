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
  put(r: FileRecord): Promise<void>;
  remove(localId: string): Promise<void>;
  getMeta(key: MetaKey): Promise<string | null>;
  setMeta(key: MetaKey, value: string | null): Promise<void>;
  subscribe(listener: () => void): () => void; // fires after put/remove
}

export function createEmitter() {
  const listeners = new Set<() => void>();
  return {
    subscribe(l: () => void) {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
    emit() {
      [...listeners].forEach((l) => l());
    },
  };
}
