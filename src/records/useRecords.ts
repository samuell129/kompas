// Screens read tasks and projects through the file index and write through the record service.
import { useMemo } from 'react';
import type { IndexEntry } from '../data/fileIndex';
import { useIndex } from '../data/useIndex';
import { useRecordService } from '../notes/NotesContext';
import type { RecordFolder, RecordService } from './records';

export function useRecords(): RecordService {
  return useRecordService();
}

/** A conflict copy (spec 5.3) waits on the Conflicts screen; it is not a second task or project. */
export const isConflictCopy = (e: IndexEntry) => e.fields.conflictOf != null;

/** Every live file in the folder, without conflict copies. */
export function useRecordList(folder: RecordFolder | string): IndexEntry[] {
  const entries = useIndex((ix) => ix.inFolder(folder));
  return useMemo(() => entries.filter((e) => !isConflictCopy(e)), [entries]);
}

/** The task or project with this frontmatter id, in any folder. */
export function useRecordById(id: string | undefined): IndexEntry | undefined {
  const all = useIndex((ix) => ix.all());
  return useMemo(() => (id ? all.find((e) => e.fields.id === id) : undefined), [all, id]);
}
