import { openDB, type IDBPDatabase } from 'idb';
import type { FileRecord } from '../model/types';
import { createRecordCache } from './recordCache';
import { createEmitter, type Store } from './types';

const isLost = (e: unknown) =>
  e instanceof Error && (e.name === 'InvalidStateError' || /connection.*(lost|clos)/i.test(e.message) || /database.*clos/i.test(e.message));

export function createWebStore(dbName = 'kompas'): Store {
  let opened: Promise<IDBPDatabase> | null = null;
  const connect = () => {
    if (opened) return opened;
    const p: Promise<IDBPDatabase> = openDB(dbName, 1, {
      upgrade(db) {
        const files = db.createObjectStore('files', { keyPath: 'localId' });
        files.createIndex('driveItemId', 'driveItemId');
        db.createObjectStore('meta');
      },
      terminated: (): void => drop(p),
    });
    p.catch(() => drop(p)); // the next call tries again
    return (opened = p);
  };
  const drop = (p: Promise<IDBPDatabase>) => {
    if (opened === p) opened = null;
  };
  // The browser may drop the connection while the app stays open (iPhone after a while in the background):
  // it is opened again and the work done once more. Every one of ours can be repeated safely.
  async function withDb<T>(work: (db: IDBPDatabase) => Promise<T>): Promise<T> {
    const p = connect();
    try {
      return await work(await p);
    } catch (e) {
      if (!isLost(e)) throw e;
      drop(p);
      void p.then((db) => db.close()).catch(() => undefined);
      return work(await connect());
    }
  }
  const ev = createEmitter();
  const cache = createRecordCache(() => withDb((db) => db.getAll('files')));
  // Other windows/tabs of this app share the database: tell them about our writes so their
  // lists and open editors refresh, and fire our listeners for theirs. The message names the file;
  // one without a name (an older version of the app) means anything may have changed.
  const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(`kompas:${dbName}`) : null;
  if (channel) {
    channel.onmessage = async (e: MessageEvent) => {
      const { id, soon } = (e.data ?? {}) as { id?: string; soon?: boolean };
      try {
        if (id) cache.changed(id, ((await withDb((db) => db.get('files', id))) as FileRecord | undefined) ?? null);
        else cache.forget();
      } catch {
        cache.forget();
      }
      ev.emit(soon);
    };
    (channel as unknown as { unref?: () => void }).unref?.(); // never keeps a Node test process alive
  }
  // A window that slept in the background may have missed messages.
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') cache.forget();
    });
  }
  const changed = (id: string, r: FileRecord | null, soon?: boolean) => {
    cache.changed(id, r);
    ev.emit(soon);
    try {
      channel?.postMessage({ id, soon });
    } catch {
      /* closed channel: other tabs refresh on their next own write/sync */
    }
  };
  return {
    getAll: cache.all,
    async get(id) {
      return ((await withDb((db) => db.get('files', id))) as FileRecord | undefined) ?? null;
    },
    async getByDriveId(id) {
      return ((await withDb((db) => db.getFromIndex('files', 'driveItemId', id))) as FileRecord | undefined) ?? null;
    },
    async put(r, soon) {
      const written = { ...r };
      await withDb((db) => db.put('files', written));
      changed(r.localId, written, soon);
    },
    async remove(id) {
      await withDb((db) => db.delete('files', id));
      changed(id, null);
    },
    async getMeta(key) {
      return ((await withDb((db) => db.get('meta', key))) as string | undefined) ?? null;
    },
    async setMeta(key, value) {
      await withDb(async (db) => {
        if (value === null) await db.delete('meta', key);
        else await db.put('meta', value, key);
      });
    },
    subscribe: ev.subscribe,
  };
}
export async function openStore(): Promise<Store> {
  return createWebStore();
}
