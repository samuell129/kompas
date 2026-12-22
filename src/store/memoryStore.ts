import type { FileRecord } from '../model/types';
import { createEmitter, type MetaKey, type Store } from './types';

export function createMemoryStore(): Store {
  const files = new Map<string, FileRecord>();
  const meta = new Map<MetaKey, string>();
  const ev = createEmitter();
  return {
    async getAll() {
      return [...files.values()].map((r) => ({ ...r }));
    },
    async get(id) {
      const r = files.get(id);
      return r ? { ...r } : null;
    },
    async getByDriveId(id) {
      for (const r of files.values()) if (r.driveItemId === id) return { ...r };
      return null;
    },
    async put(r, soon) {
      files.set(r.localId, { ...r });
      ev.emit(soon);
    },
    async remove(id) {
      files.delete(id);
      ev.emit();
    },
    async getMeta(key) {
      return meta.get(key) ?? null;
    },
    async setMeta(key, value) {
      if (value === null) meta.delete(key);
      else meta.set(key, value);
    },
    subscribe: ev.subscribe,
  };
}
