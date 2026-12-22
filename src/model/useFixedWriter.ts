// Writing one fixed-path file (a day, a review) from a screen. Ticks save at once; typed text saves
// after a short pause, so typing doesn't write (and sync) a file per keystroke. What is waiting is
// saved when the screen closes, moves to another file, or the app goes to the background.
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { usePageHide } from '../ui/usePageHide';
import { saveOrTell, tellConflict } from '../ui/notice';
import { createTypedQueue, type TypedEdit } from './typedSave';

type Fields = Record<string, unknown>;
interface Files {
  update(key: string, change: (fields: Fields) => Fields): Promise<void>;
  saveTyped(key: string, edits: TypedEdit[]): Promise<boolean>;
}
const TYPING_PAUSE_MS = 400;

export interface FixedWriter {
  /** Saves a value now (ticks, picks). An empty value removes the field. */
  set(field: string, value: unknown): Promise<void>;
  /** Saves typed text once typing pauses. `base` is what the box showed before the typing (useTyped). */
  type(field: string, value: unknown, base: unknown): void;
  /** Saves what is waiting, then applies a change to several fields at once (checklists). */
  change(fn: (fields: Fields) => Fields): Promise<void>;
  /** Saves anything still waiting. */
  flush(): Promise<void>;
}

export function useFixedWriter(files: Files, key: string, what: string): FixedWriter {
  const queue = useRef(createTypedQueue());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const write = useCallback(
    (k: string, job: () => Promise<unknown>) =>
      saveOrTell(`${what.charAt(0).toUpperCase()}${what.slice(1)} not saved`, job, { key: `${what}:${k}` }),
    [what],
  );

  // Writes what is waiting to `k` (the file it was typed in), then `then` if given.
  const flushTo = useCallback(
    async (k: string, then?: (fields: Fields) => Fields): Promise<void> => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
      const edits = queue.current.take();
      if (edits.length) await write(k, async () => (await files.saveTyped(k, edits)) && tellConflict());
      if (then) await write(k, () => files.update(k, then));
    },
    [files, write],
  );

  useEffect(
    () => () => {
      void flushTo(key);
      queue.current = createTypedQueue();
    },
    [key, flushTo],
  );
  usePageHide(() => void flushTo(key));

  return useMemo<FixedWriter>(
    () => ({
      set: (field, value) => {
        queue.current.type(field, value);
        return flushTo(key);
      },
      type: (field, value, base) => {
        queue.current.type(field, value, base);
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => void flushTo(key), TYPING_PAUSE_MS);
      },
      change: (fn) => flushTo(key, fn),
      flush: () => flushTo(key),
    }),
    [key, flushTo],
  );
}
