// The focus timer (spec 8.12), as plain functions on a small state object; times are milliseconds
// (Date.now()). One timer at a time. While it runs, `endsAt` is when it ends; paused, `endsAt` is null
// and `leftMs` holds what is left. `ranMs` is the time it ran before the current stretch began at
// `startedAt`, so pauses never count as focus time. `addedMs` is what was already added to the task.

export const FOCUS_MS = 25 * 60_000;
const MIN = 60_000;

export type FocusState = {
  taskId: string;
  title: string;
  endsAt: number | null;
  leftMs: number;
  startedAt: number;
  ranMs: number;
  addedMs: number;
  /** When it was started; never changes, so it tells this timer from a later one on the same task. */
  since: number;
} | null;

type Running = NonNullable<FocusState>;

export function start(taskId: string, title: string, now: number): Running {
  return { taskId, title, endsAt: now + FOCUS_MS, leftMs: FOCUS_MS, startedAt: now, ranMs: 0, addedMs: 0, since: now };
}

/** Milliseconds left (0 once it has run out). */
export function remaining(s: Running, now: number): number {
  return s.endsAt === null ? s.leftMs : Math.max(0, s.endsAt - now);
}

/** Milliseconds it has run so far: pauses and the time after it ran out are not counted. */
function ran(s: Running, now: number): number {
  if (s.endsAt === null) return s.ranMs;
  return s.ranMs + Math.max(0, Math.min(now, s.endsAt) - s.startedAt);
}

export function pause(s: Running, now: number): Running {
  if (s.endsAt === null) return s;
  return { ...s, endsAt: null, leftMs: remaining(s, now), ranMs: ran(s, now) };
}

export function resume(s: Running, now: number): Running {
  if (s.endsAt !== null) return s;
  return { ...s, endsAt: now + s.leftMs, startedAt: now };
}

/** Five minutes more or less; never below 0. */
export function shift(s: Running, minutes: 5 | -5, now: number): Running {
  const left = Math.max(0, remaining(s, now) + minutes * MIN);
  if (s.endsAt === null) return { ...s, leftMs: left };
  // Fold the stretch so far into ranMs, so moving the end does not change the time already run.
  return { ...s, endsAt: now + left, leftMs: left, startedAt: now, ranMs: ran(s, now) };
}

/** Whole minutes run since the start, minus what was already added to the task. */
export function minutesToAdd(s: Running, now: number): number {
  return Math.floor((ran(s, now) - s.addedMs) / MIN);
}

export function withAdded(s: Running, minutes: number): Running {
  return { ...s, addedMs: s.addedMs + minutes * MIN };
}

/** "mm:ss", rounding up so it shows 25:00 at the start and 00:00 only at the end. */
export function clock(ms: number): string {
  const total = Math.ceil(ms / 1000);
  const p2 = (n: number) => String(n).padStart(2, '0');
  return `${p2(Math.floor(total / 60))}:${p2(total % 60)}`;
}
