// Reading and writing one day's fields from a screen. Ticks save at once; typed text saves after a
// short pause, so typing a journal answer doesn't write (and sync) a file per keystroke.
import { useMemo } from 'react';
import { useIndex } from '../data/useIndex';
import { useDays } from '../notes/NotesContext';
import { useFixedWriter, type FixedWriter } from '../model/useFixedWriter';
import { dayPath } from './days';
import type { DayFields } from './dayFields';

const COMMON = new Set(['id', 'type', 'created', 'updated', 'tags']);

/** The day's own fields, or null when the day has no file yet (shown as "–"). */
export function useDayFields(key: string): DayFields | null {
  const fields = useIndex((ix) => ix.byPath(dayPath(key))?.fields ?? null);
  return useMemo(() => {
    if (!fields) return null;
    return Object.fromEntries(Object.entries(fields).filter(([k]) => !COMMON.has(k)));
  }, [fields]);
}

export type DayWriter = FixedWriter;

export function useDayWriter(key: string): DayWriter {
  const days = useDays();
  return useFixedWriter(days.update, key, 'day');
}
