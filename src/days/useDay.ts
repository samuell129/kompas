// Reading and writing one day's fields from a screen. Ticks save at once; typed text saves after a
// short pause, so typing a journal answer doesn't write (and sync) a file per keystroke.
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useIndex } from '../data/useIndex';
import { useDays } from '../notes/NotesContext';
import { usePageHide } from '../ui/usePageHide';
import { dayPath } from './days';
import { withField, type DayFields } from './dayFields';

const COMMON = new Set(['id', 'type', 'created', 'updated', 'tags']);
const TYPING_PAUSE_MS = 400;

/** The day's own fields, or null when the day has no file yet (shown as "–"). */
export function useDayFields(key: string): DayFields | null {
  const fields = useIndex((ix) => ix.byPath(dayPath(key))?.fields ?? null);
  return useMemo(() => {
    if (!fields) return null;
    return Object.fromEntries(Object.entries(fields).filter(([k]) => !COMMON.has(k)));
  }, [fields]);
}

export interface DayWriter {
  /** Saves a value now (ticks, picks). An empty value removes the field. */
  set(field: string, value: unknown): Promise<void>;
  /** Saves typed text once typing pauses; the latest value per field wins. */
  type(field: string, value: unknown): void;
  /** Saves anything still waiting. Also runs when the screen closes or moves to another day. */
  flush(): Promise<void>;
}

export function useDayWriter(key: string): DayWriter {
  const days = useDays();
  const pending = useRef(new Map<string, unknown>());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const write = useCallback(
    (dayKey: string, entries: [string, unknown][]) =>
      days
        .update(dayKey, (fields) => entries.reduce((acc, [f, v]) => withField(acc, f, v), fields))
        .catch((e) => console.warn('Saving the day failed', e)),
    [days],
  );

  // Writes what is waiting to `dayKey` (the day it was typed on).
  const flushTo = useCallback(
    (dayKey: string) => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
      const entries = [...pending.current.entries()];
      pending.current.clear();
      return entries.length ? write(dayKey, entries) : Promise.resolve();
    },
    [write],
  );

  // Leaving the screen, or switching to another day: save what was typed on this one first.
  useEffect(() => () => void flushTo(key), [key, flushTo]);
  // The app going to the background may be the last chance before it is killed.
  usePageHide(() => void flushTo(key));

  return useMemo<DayWriter>(
    () => ({
      set: (field, value) => {
        pending.current.set(field, value);
        return flushTo(key);
      },
      type: (field, value) => {
        pending.current.set(field, value);
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => void flushTo(key), TYPING_PAUSE_MS);
      },
      flush: () => flushTo(key),
    }),
    [key, flushTo],
  );
}
