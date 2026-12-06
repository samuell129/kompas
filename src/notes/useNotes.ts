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

// Live single record (null when missing or deleted). Returns undefined until the record for
// THIS localId has loaded, so a stale record from a previous id is never exposed.
export function useNoteRecord(localId: string): FileRecord | null | undefined {
  const store = useNotesStore();
  const [state, setState] = useState<{ id: string; rec: FileRecord | null } | null>(null);
  useEffect(() => {
    let alive = true;
    const load = async () => {
      const r = await store.get(localId);
      if (alive) setState({ id: localId, rec: r && !r.deleted ? r : null });
    };
    load();
    const unsub = store.subscribe(load);
    return () => {
      alive = false;
      unsub();
    };
  }, [store, localId]);
  return state && state.id === localId ? state.rec : undefined;
}

// Live list of conflict copies with their originals.
export function useConflicts(): { copy: FileRecord; original: FileRecord | null }[] {
  const store = useNotesStore();
  const service = useNotesService();
  const [items, setItems] = useState<{ copy: FileRecord; original: FileRecord | null }[]>([]);
  useEffect(() => {
    let alive = true;
    let seq = 0;
    const load = async () => {
      const mine = ++seq;
      const list = await service.listConflicts();
      if (alive && mine === seq) setItems(list);
    };
    load();
    const unsub = store.subscribe(load);
    return () => {
      alive = false;
      unsub();
    };
  }, [store, service]);
  return items;
}
