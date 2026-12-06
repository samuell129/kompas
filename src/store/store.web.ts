import { openDB } from 'idb';
import type { FileRecord } from '../model/types';
import { createEmitter, type MetaKey, type Store } from './types';

export function createWebStore(dbName = 'kompas'): Store {
  const dbp = openDB(dbName, 1, {
    upgrade(db) {
      const files = db.createObjectStore('files', { keyPath: 'localId' });
      files.createIndex('driveItemId', 'driveItemId');
      db.createObjectStore('meta');
    },
  });
  const ev = createEmitter();
  return {
    async getAll() {
      return (await dbp).getAll('files');
    },
    async get(id) {
      return ((await (await dbp).get('files', id)) as FileRecord | undefined) ?? null;
    },
    async getByDriveId(id) {
      return ((await (await dbp).getFromIndex('files', 'driveItemId', id)) as FileRecord | undefined) ?? null;
    },
    async put(r) {
      await (await dbp).put('files', r);
      ev.emit();
    },
    async remove(id) {
      await (await dbp).delete('files', id);
      ev.emit();
    },
    async getMeta(key) {
      return ((await (await dbp).get('meta', key)) as string | undefined) ?? null;
    },
    async setMeta(key, value) {
      const db = await dbp;
      if (value === null) await db.delete('meta', key);
      else await db.put('meta', value, key);
    },
    subscribe: ev.subscribe,
  };
}
export async function openStore(): Promise<Store> {
  return createWebStore();
}
