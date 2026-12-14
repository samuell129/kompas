// The running workout (spec 8.12) as plain data and pure steps, so it can be kept on the device and
// survive a reload. Every time is in milliseconds and passed in. Clocks run on "active time": wall
// time minus the time spent paused, so a pause stops the set clock, the rest countdown and the
// AMRAP countdown alike. Sets mode follows obsidian_glass's workout.js: after a set comes its rest
// (if any), then the next set of the same exercise, then the next unfinished exercise.
import { secondsOf, type Routine } from './routine';

export interface PlanItem {
  name: string;
  sets: number;
  reps: string;
  /** Seconds for a timed exercise ("45 s"), else null. */
  target: number | null;
  rest: number;
  note: string;
  media: string;
}

interface Common {
  routineId: string;
  name: string;
  taskId?: string;
  /** The day the session belongs to (its habit tick and task). */
  day: string;
  plan: PlanItem[];
  /** Active time at the start. */
  started: number;
  /** Wall time when paused; null while running. */
  paused: number | null;
  pausedFor: number;
  /** Active time when it finished. */
  ended?: number;
}

export interface SetsSession extends Common {
  mode: 'sets';
  ex: number;
  log: string[][];
  phase: 'ready' | 'set' | 'rest' | 'finished';
  /** Active time when the phase began. */
  at: number;
  restFor: number;
}

export interface AmrapSession extends Common {
  mode: 'amrap';
  capMs: number;
  rounds: number;
  ticks: boolean[];
  phase: 'ready' | 'running' | 'finished';
  at: number;
}

export type Session = SetsSession | AmrapSession;

/** Active time now: wall time minus pauses (frozen while paused). */
const active = (s: Session, now: number) => (s.paused ?? now) - s.pausedFor;

export function startSession(routine: Routine, day: string, now: number, taskId?: string): Session {
  const plan: PlanItem[] = routine.exercises
    .filter((x) => x.name.trim())
    .map((x) => ({ name: x.name, sets: x.sets, reps: x.reps, target: secondsOf(x.reps), rest: x.rest, note: x.note, media: x.media }));
  const common = {
    routineId: routine.id,
    name: routine.name,
    ...(taskId ? { taskId } : {}),
    day,
    plan,
    started: now,
    paused: null,
    pausedFor: 0,
  };
  if (routine.format === 'amrap')
    return { ...common, mode: 'amrap', capMs: routine.timeCap * 60_000, rounds: 0, ticks: plan.map(() => false), phase: 'ready', at: now };
  return { ...common, mode: 'sets', ex: 0, log: plan.map(() => []), phase: 'ready', at: now, restFor: 0 };
}

const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

/** Start set (sets mode, also during a rest) or Start (AMRAP). */
export function startSet(s: Session, now: number): Session {
  if (s.mode === 'amrap') return s.phase === 'ready' ? { ...s, phase: 'running', at: active(s, now) } : s;
  return s.phase === 'ready' || s.phase === 'rest' ? { ...s, phase: 'set', at: active(s, now) } : s;
}

/** After a logged set: its rest, then the next set, then the next unfinished exercise, or finished. */
function advance(s: SetsSession, now: number): SetsSession {
  const t = active(s, now);
  const x = s.plan[s.ex];
  const restOrReady = x.rest > 0 ? 'rest' : 'ready';
  if (s.log[s.ex].length < x.sets) return { ...s, phase: restOrReady, restFor: x.rest, at: t };
  const unfinished = (i: number) => s.log[i].length < s.plan[i].sets;
  let next = s.plan.findIndex((_, i) => i > s.ex && unfinished(i));
  if (next < 0) next = s.plan.findIndex((_, i) => unfinished(i));
  if (next < 0) return { ...s, phase: 'finished', at: t, ended: t };
  return { ...s, ex: next, phase: restOrReady, restFor: x.rest, at: t };
}

const logged = (s: SetsSession, what: string): SetsSession => ({ ...s, log: s.log.map((l, i) => (i === s.ex ? [...l, what] : l)) });

/** Done set: logs the reps (or `what`), or the set's time for a timed exercise. */
export function doneSet(s: Session, now: number, what?: string): Session {
  if (s.mode !== 'sets' || s.phase === 'finished') return s;
  const x = s.plan[s.ex];
  const entry = what ?? (x.target !== null ? clock(setElapsed(s, now)) : x.reps || '✓');
  return advance(logged(s, entry), now);
}

/** Skip set: logs "skipped" for the next set of the current exercise and moves on. */
export function skipSet(s: Session, now: number): Session {
  if (s.mode !== 'sets' || s.phase === 'finished') return s;
  return advance(logged(s, 'skipped'), now);
}

export function addRest(s: Session, seconds: number): Session {
  return s.mode === 'sets' && s.phase === 'rest' ? { ...s, restFor: s.restFor + seconds } : s;
}

export function skipRest(s: Session, now: number): Session {
  return s.mode === 'sets' && s.phase === 'rest' ? { ...s, phase: 'ready', at: active(s, now) } : s;
}

export function pauseSession(s: Session, now: number): Session {
  return s.paused !== null || s.phase === 'finished' ? s : { ...s, paused: now };
}

export function resumeSession(s: Session, now: number): Session {
  return s.paused === null ? s : { ...s, paused: null, pausedFor: s.pausedFor + (now - s.paused) };
}

/** AMRAP: tick an exercise of this round; ticking the last one counts the round. */
export function tickExercise(s: Session, i: number): Session {
  if (s.mode !== 'amrap' || s.phase === 'finished') return s;
  const ticks = s.ticks.map((v, j) => (j === i ? !v : v));
  return ticks.every(Boolean) ? { ...s, rounds: s.rounds + 1, ticks: ticks.map(() => false) } : { ...s, ticks };
}

export function addRound(s: Session): Session {
  return s.mode === 'amrap' && s.phase !== 'finished' ? { ...s, rounds: s.rounds + 1, ticks: s.ticks.map(() => false) } : s;
}

export function finish(s: Session, now: number): Session {
  if (s.phase === 'finished') return s;
  const t = active(s, now);
  const ended = s.mode === 'amrap' && s.phase === 'running' ? Math.min(t, s.at + s.capMs) : t;
  return { ...s, phase: 'finished', ended } as Session;
}

/** Seconds left of the rest (0 outside a rest). */
export function restLeft(s: Session, now: number): number {
  if (s.mode !== 'sets' || s.phase !== 'rest') return 0;
  return Math.max(0, Math.ceil((s.restFor * 1000 - (active(s, now) - s.at)) / 1000));
}

/** Seconds since the set started (0 outside a set). */
export function setElapsed(s: Session, now: number): number {
  return s.mode === 'sets' && s.phase === 'set' ? Math.max(0, Math.floor((active(s, now) - s.at) / 1000)) : 0;
}

/** Seconds left of the AMRAP time cap (the whole cap before Start). */
export function amrapLeft(s: Session, now: number): number {
  if (s.mode !== 'amrap') return 0;
  if (s.phase === 'ready') return Math.round(s.capMs / 1000);
  const end = s.phase === 'finished' ? (s.ended ?? s.at + s.capMs) : active(s, now);
  return Math.max(0, Math.ceil((s.capMs - (end - s.at)) / 1000));
}

/** What time alone changes: a rest that ran out → ready; an AMRAP whose cap ran out → finished. */
export function tick(s: Session, now: number): Session {
  if (s.mode === 'sets' && s.phase === 'rest' && restLeft(s, now) === 0) return { ...s, phase: 'ready', at: s.at + s.restFor * 1000 };
  if (s.mode === 'amrap' && s.phase === 'running' && amrapLeft(s, now) === 0) return finish(s, now);
  return s;
}

/** What goes onto the workout task: minutes (pauses left out), and the sets log or the rounds. */
export function result(s: Session, now: number): { minutes: number; setsLog?: string[]; done?: number; rounds?: number } {
  const minutes = Math.max(1, Math.round(((s.ended ?? active(s, now)) - s.started) / 60_000));
  if (s.mode === 'amrap') return { minutes, rounds: s.rounds };
  const setsLog = s.plan.map((x, i) => (s.log[i].length ? `${x.name}: ${s.log[i].join(', ')}` : '')).filter(Boolean);
  const done = s.log.flat().filter((v) => v !== 'skipped').length;
  return { minutes, setsLog, done };
}
