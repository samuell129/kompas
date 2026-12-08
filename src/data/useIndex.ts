// React access to the file index: the component re-renders whenever the index changes.
import { useSyncExternalStore } from 'react';
import { useFileIndex } from '../notes/NotesContext';
import type { FileIndex } from './fileIndex';

/** Reads from the index with `select`; re-runs on every index change. */
export function useIndex<T>(select: (ix: FileIndex) => T): T {
  const ix = useFileIndex();
  useSyncExternalStore(ix.subscribe, ix.version, ix.version);
  return select(ix);
}
