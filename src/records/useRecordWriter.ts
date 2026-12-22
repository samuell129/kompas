// Writing one task or project from a screen, like useDayWriter does for a day: choices save at
// once; typed text (a field or the body) saves after a short pause, and whatever is still waiting
// is saved when the screen closes or the app goes to the background.
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { usePageHide } from '../ui/usePageHide';
import type { RecordFields } from './records';
import { useRecords } from './useRecords';
import { saveOrTell, tellConflict } from '../ui/notice';
import { createTypedQueue } from '../model/typedSave';

const TYPING_PAUSE_MS = 400;

export interface RecordWriter {
  /** Changes fields now (a status, a tick, a list). */
  change(fn: (fields: RecordFields) => RecordFields): Promise<void>;
  /**
   * Saves a typed field once typing pauses; an empty value removes it. `base` is what the box showed
   * before (useTyped), `read` how it reads the file's value when it is not text.
   */
  type(field: string, value: unknown, base: unknown, read?: (stored: unknown) => unknown): void;
  /** Saves the typed body once typing pauses. */
  typeBody(text: string, base: string): void;
  /** Saves anything still waiting. */
  flush(): Promise<void>;
}

export function useRecordWriter(id: string): RecordWriter {
  const records = useRecords();
  const queue = useRef(createTypedQueue());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flushTo = useCallback(
    async (recordId: string) => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
      const edits = queue.current.take();
      if (!edits.length) return;
      await saveOrTell('Changes not saved', async () => void ((await records.saveTyped(recordId, edits)) && tellConflict()), {
        key: recordId,
      });
    },
    [records],
  );

  // Leaving the screen (or moving to another record): save what was typed here first.
  useEffect(
    () => () => {
      void flushTo(id);
      queue.current = createTypedQueue();
    },
    [id, flushTo],
  );
  usePageHide(() => void flushTo(id));

  return useMemo<RecordWriter>(() => {
    const later = () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void flushTo(id), TYPING_PAUSE_MS);
    };
    return {
      change: async (fn) => {
        await flushTo(id);
        await saveOrTell('Changes not saved', () => records.update(id, fn), { key: id });
      },
      type: (field, value, base, read) => {
        queue.current.type(field, value, base, read);
        later();
      },
      typeBody: (text, base) => {
        queue.current.type(null, text, base);
        later();
      },
      flush: () => flushTo(id),
    };
  }, [id, flushTo, records]);
}
