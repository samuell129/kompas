import { useEffect, useState } from 'react';
import type { FileRecord } from '../model/types';
import { useNotesService, useNotesStore } from './NotesContext';

export { useNotesService } from './NotesContext';

// Live list of a folder; re-reads whenever the store changes.
export function useNotes(folder: 'inbox' | 'notes'): FileRecord[] {
  const store = useNotesStore();
  const service = useNotesService();
  const [items, setItems] = useState<FileRecord[]>([]);
  useEffect(() => {
    let alive = true;
    let seq = 0;
    const load = async () => {
      const mine = ++seq;
      const list = await service.list(folder);
      if (alive && mine === seq) setItems(list);
    };
    load();
    const unsub = store.subscribe(load);
    return () => {
      alive = false;
      unsub();
    };
  }, [store, service, folder]);
  return items;
}

// Live single record (null when missing or deleted).
export function useNoteRecord(localId: string): FileRecord | null | undefined {
  const store = useNotesStore();
  const [rec, setRec] = useState<FileRecord | null | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    const load = async () => {
      const r = await store.get(localId);
      if (alive) setRec(r && !r.deleted ? r : null);
    };
    load();
    const unsub = store.subscribe(load);
    return () => {
      alive = false;
      unsub();
    };
  }, [store, localId]);
  return rec;
}
