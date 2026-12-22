// Writing one fixed-path file (a day, a review) from a screen. Ticks save at once; typed text saves
// after a short pause, so typing doesn't write (and sync) a file per keystroke. What is waiting is
// saved when the screen closes, moves to another file, or the app goes to the background.
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { usePageHide } from '../ui/usePageHide';
import { withField } from '../days/dayFields';
import { saveOrTell } from '../ui/notice';

type Fields = Record<string, unknown>;
type Update = (key: string, change: (fields: Fields) => Fields) => Promise<void>;
const TYPING_PAUSE_MS = 400;

export interface FixedWriter {
  /** Saves a value now (ticks, picks). An empty value removes the field. */
  set(field: string, value: unknown): Promise<void>;
  /** Saves typed text once typing pauses; the latest value per field wins. */
  type(field: string, value: unknown): void;
  /** Saves what is waiting, then applies a change to several fields at once (checklists). */
  change(fn: (fields: Fields) => Fields): Promise<void>;
  /** Saves anything still waiting. */
  flush(): Promise<void>;
}

export function useFixedWriter(update: Update, key: string, what: string): FixedWriter {
  const pending = useRef(new Map<string, unknown>());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const write = useCallback(
    (k: string, fn: (fields: Fields) => Fields) =>
      saveOrTell(`${what.charAt(0).toUpperCase()}${what.slice(1)} not saved`, () => update(k, fn), { key: `${what}:${k}` }).then(
        () => undefined,
      ),
    [update, what],
  );

  // Writes what is waiting to `k` (the file it was typed in), then `then` if given.
  const flushTo = useCallback(
    (k: string, then?: (fields: Fields) => Fields) => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
      const entries = [...pending.current.entries()];
      pending.current.clear();
      if (!entries.length && !then) return Promise.resolve();
      return write(k, (fields) => {
        const typed = entries.reduce((acc, [f, v]) => withField(acc, f, v), fields);
        return then ? then(typed) : typed;
      });
    },
    [write],
  );

  useEffect(() => () => void flushTo(key), [key, flushTo]);
  usePageHide(() => void flushTo(key));

  return useMemo<FixedWriter>(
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
      change: (fn) => flushTo(key, fn),
      flush: () => flushTo(key),
    }),
    [key, flushTo],
  );
}
