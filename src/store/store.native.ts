import * as SQLite from 'expo-sqlite';
import type { FileRecord } from '../model/types';
import { createRecordCache } from './recordCache';
import { createEmitter, type MetaKey, type Store } from './types';

interface Row {
  localId: string;
  driveItemId: string | null;
  path: string;
  content: string;
  baseContent: string | null;
  remoteETag: string | null;
  remoteCTag: string | null;
  dirty: number;
  pendingRename: string | null;
  deleted: number;
}

const fromRow = (r: Row): FileRecord => ({ ...r, dirty: r.dirty === 1, deleted: r.deleted === 1 });

export async function createNativeStore(dbName = 'kompas.db'): Promise<Store> {
  const db = await SQLite.openDatabaseAsync(dbName);
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS files (
      localId TEXT PRIMARY KEY NOT NULL,
      driveItemId TEXT,
      path TEXT NOT NULL,
      content TEXT NOT NULL,
      baseContent TEXT,
      remoteETag TEXT,
      remoteCTag TEXT,
      dirty INTEGER NOT NULL DEFAULT 0,
      pendingRename TEXT,
      deleted INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS files_driveItemId ON files (driveItemId);
    CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY NOT NULL, value TEXT);
  `);
  const ev = createEmitter();
  const cache = createRecordCache(async () => (await db.getAllAsync<Row>('SELECT * FROM files')).map(fromRow));
  return {
    getAll: cache.all,
    async get(id) {
      const r = await db.getFirstAsync<Row>('SELECT * FROM files WHERE localId = ?', id);
      return r ? fromRow(r) : null;
    },
    async getByDriveId(id) {
      const r = await db.getFirstAsync<Row>('SELECT * FROM files WHERE driveItemId = ?', id);
      return r ? fromRow(r) : null;
    },
    async put(rec, soon) {
      const r = { ...rec };
      await db.runAsync(
        `INSERT OR REPLACE INTO files
         (localId, driveItemId, path, content, baseContent, remoteETag, remoteCTag, dirty, pendingRename, deleted)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        r.localId,
        r.driveItemId,
        r.path,
        r.content,
        r.baseContent,
        r.remoteETag,
        r.remoteCTag,
        r.dirty ? 1 : 0,
        r.pendingRename,
        r.deleted ? 1 : 0,
      );
      cache.changed(r.localId, r);
      ev.emit(soon);
    },
    async remove(id) {
      await db.runAsync('DELETE FROM files WHERE localId = ?', id);
      cache.changed(id, null);
      ev.emit();
    },
    async getMeta(key: MetaKey) {
      const r = await db.getFirstAsync<{ value: string | null }>('SELECT value FROM meta WHERE key = ?', key);
      return r?.value ?? null;
    },
    async setMeta(key: MetaKey, value) {
      if (value === null) await db.runAsync('DELETE FROM meta WHERE key = ?', key);
      else await db.runAsync('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)', key, value);
    },
    subscribe: ev.subscribe,
  };
}
export function openStore(): Promise<Store> {
  return createNativeStore();
}
