import { openDB } from 'idb';
import type { FileRecord } from '../model/types';
import { createRecordCache } from './recordCache';
import { createEmitter, type Store } from './types';

export function createWebStore(dbName = 'kompas'): Store {
  const dbp = openDB(dbName, 1, {
    upgrade(db) {
      const files = db.createObjectStore('files', { keyPath: 'localId' });
      files.createIndex('driveItemId', 'driveItemId');
      db.createObjectStore('meta');
    },
  });
  const ev = createEmitter();
  const cache = createRecordCache(async () => (await dbp).getAll('files'));
  // Other windows/tabs of this app share the database: tell them about our writes so their
  // lists and open editors refresh, and fire our listeners for theirs. The message names the file;
  // one without a name (an older version of the app) means anything may have changed.
  const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(`kompas:${dbName}`) : null;
  if (channel) {
    channel.onmessage = async (e: MessageEvent) => {
      const id = (e.data as { id?: string } | null)?.id;
      try {
        if (id) cache.changed(id, ((await (await dbp).get('files', id)) as FileRecord | undefined) ?? null);
        else cache.forget();
      } catch {
        cache.forget();
      }
      ev.emit();
    };
    (channel as unknown as { unref?: () => void }).unref?.(); // never keeps a Node test process alive
  }
  // A window that slept in the background may have missed messages.
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') cache.forget();
    });
  }
  const changed = (id: string, r: FileRecord | null) => {
    cache.changed(id, r);
    ev.emit();
    try {
      channel?.postMessage({ id });
    } catch {
      /* closed channel: other tabs refresh on their next own write/sync */
    }
  };
  return {
    getAll: cache.all,
    async get(id) {
      return ((await (await dbp).get('files', id)) as FileRecord | undefined) ?? null;
    },
    async getByDriveId(id) {
      return ((await (await dbp).getFromIndex('files', 'driveItemId', id)) as FileRecord | undefined) ?? null;
    },
    async put(r) {
      const written = { ...r };
      await (await dbp).put('files', written);
      changed(r.localId, written);
    },
    async remove(id) {
      await (await dbp).delete('files', id);
      changed(id, null);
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
