// Writing one task or project from a screen, like useDayWriter does for a day: choices save at
// once; typed text (a field or the body) saves after a short pause, and whatever is still waiting
// is saved when the screen closes or the app goes to the background.
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { usePageHide } from '../ui/usePageHide';
import { withValue, type RecordFields } from './records';
import { useRecords } from './useRecords';
import { saveOrTell } from '../ui/notice';

const TYPING_PAUSE_MS = 400;

export interface RecordWriter {
  /** Changes fields now (a status, a tick, a list). */
  change(fn: (fields: RecordFields) => RecordFields): Promise<void>;
  /** Saves a typed field once typing pauses; an empty value removes it. */
  type(field: string, value: string): void;
  /** Saves the typed body once typing pauses. */
  typeBody(text: string): void;
  /** Saves anything still waiting. */
  flush(): Promise<void>;
}

export function useRecordWriter(id: string): RecordWriter {
  const records = useRecords();
  const fields = useRef(new Map<string, string>());
  const body = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flushTo = useCallback(
    async (recordId: string) => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
      const entries = [...fields.current.entries()];
      const text = body.current;
      fields.current.clear();
      body.current = null;
      const save = (job: () => Promise<void>) => saveOrTell('Changes not saved', job, { key: recordId });
      if (entries.length) await save(() => records.update(recordId, (f) => entries.reduce((acc, [k, v]) => withValue(acc, k, v), f)));
      if (text !== null) await save(() => records.setBody(recordId, text));
    },
    [records],
  );

  // Leaving the screen (or moving to another record): save what was typed here first.
  useEffect(() => () => void flushTo(id), [id, flushTo]);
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
      type: (field, value) => {
        fields.current.set(field, value);
        later();
      },
      typeBody: (text) => {
        body.current = text;
        later();
      },
      flush: () => flushTo(id),
    };
  }, [id, flushTo, records]);
}
