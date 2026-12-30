// The app's two messages at the bottom of the screen (NoticeHost draws them over every page):
// - "Task not saved, Try again": a save that failed stays here, with what it was to write, until it is
//   saved or dismissed. The next save of the same thing first writes the ones that failed, in order.
// - "Note deleted, Undo": for a few seconds, also after the page it happened on has closed.
import { useSyncExternalStore } from 'react';

type Job = () => Promise<unknown>;

interface Failed {
  message: string;
  /** What is still to be written, oldest first; empty when trying again can't help here. */
  jobs: Job[];
  running: Promise<boolean> | null;
}

export interface UndoNotice {
  id: number;
  message: string;
  undo: () => void;
  ms: number;
}

const failed = new Map<string, Failed>();
let undoNotice: UndoNotice | null = null;
let doneNotice: { id: number; message: string } | null = null;
let ids = 0;

export interface Notices {
  failure: { message: string; canRetry: boolean } | null;
  undo: UndoNotice | null;
  /** It worked, nothing to press: gone by itself. */
  done: { id: number; message: string } | null;
}

let current: Notices = { failure: null, undo: null, done: null };
const listeners = new Set<() => void>();

function tell() {
  const all = [...failed.values()];
  current = {
    failure: all.length
      ? { message: all.length === 1 ? all[0].message : `${all.length} changes not saved`, canRetry: all.some((x) => x.jobs.length > 0) }
      : null,
    undo: undoNotice,
    done: doneNotice,
  };
  [...listeners].forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
export const useNotices = (): Notices =>
  useSyncExternalStore(
    subscribe,
    () => current,
    () => current,
  );

/** The file is no longer there (deleted on another device): trying again can't work. */
const isGone = (e: unknown) => e instanceof Error && /not found/i.test(e.message);

/** A failure whose form is still open to be sent again: the message only, with Dismiss. */
export function tellFailed(message: string, e: unknown, key = message) {
  console.warn(message, e);
  failed.set(key, { message, jobs: [], running: null });
  tell();
}

/** The same text was changed on another device while it was typed here: both are kept. */
export function tellConflict() {
  failed.set('conflict', { message: 'Also changed on your other device. Your text is kept in Conflicts.', jobs: [], running: null });
  tell();
}

// Writes what waits under `key`, oldest first; stops at the first that fails again.
async function drain(key: string, f: Failed): Promise<boolean> {
  while (f.jobs.length) {
    try {
      await f.jobs[0]();
      f.jobs.shift();
    } catch (e) {
      f.running = null;
      if (isGone(e)) {
        tellFailed(`${f.message}: it was deleted`, e, key);
        return false;
      }
      console.warn(f.message, e);
      tell();
      return false;
    }
  }
  if (failed.get(key) === f) failed.delete(key);
  tell();
  return true;
}

function run(key: string, f: Failed): Promise<boolean> {
  f.running ??= drain(key, f);
  return f.running;
}

/**
 * Runs a save; when it fails the person is told and can try again. Never rejects: true once saved.
 * `key` names what is written (a record's id), so its failed saves keep their order.
 */
export async function saveOrTell(message: string, job: Job, { key = message }: { key?: string } = {}): Promise<boolean> {
  const waiting = failed.get(key);
  if (waiting) {
    waiting.jobs.push(job);
    return run(key, waiting);
  }
  try {
    await job();
    return true;
  } catch (e) {
    if (isGone(e)) {
      tellFailed(`${message}: it was deleted`, e, key);
      return false;
    }
    console.warn(message, e);
    const other = failed.get(key); // another save of the same thing failed meanwhile
    if (other) other.jobs.push(job);
    else failed.set(key, { message, jobs: [job], running: null });
    tell();
    return false;
  }
}

export function retryFailed() {
  for (const [key, f] of [...failed]) if (f.jobs.length) void run(key, f);
}

export function dismissFailed() {
  failed.clear();
  tell();
}

/** Shows "<message>, Undo" for `ms`; a newer one takes its place. */
export function offerUndo(message: string, undo: () => void, ms = 5000) {
  undoNotice = { id: ++ids, message, undo, ms };
  tell();
}

/** Says that something worked ("Path copied"), for `ms`; an Undo that waits stays. */
export function tellDone(message: string, ms = 2000) {
  const id = ++ids;
  doneNotice = { id, message };
  tell();
  setTimeout(() => {
    if (doneNotice?.id !== id) return;
    doneNotice = null;
    tell();
  }, ms);
}

/** Takes the Undo away (`id`: only if it is still that one). */
export function clearUndo(id?: number) {
  if (!undoNotice || (id !== undefined && undoNotice.id !== id)) return;
  undoNotice = null;
  tell();
}
