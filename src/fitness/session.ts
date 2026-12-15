// The running workout (spec 8.12) as plain data and pure steps, so it can be kept on the device and
// survive a reload. Every time is in milliseconds and passed in. Clocks run on "active time": wall
// time minus the time spent paused, so a pause stops the set clock, the rest countdown and the
// AMRAP countdown alike. Sets mode follows obsidian_glass's workout.js: after a set comes its rest
// (if any), then the next set of the same exercise, then the next unfinished exercise. Every set logs
// its time ("0:42", "–" when skipped), as in obsidian_glass's standalone workout timer (owner, 2026-12-15).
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
  /** A held exercise's time was reached in this set (its two beeps sounded). */
  beeped?: boolean;
}

export interface AmrapSession extends Common {
  mode: 'amrap';
  capMs: number;
  rounds: number;
  /** Seconds each finished round took. */
  roundTimes?: number[];
  ticks: boolean[];
  phase: 'ready' | 'running' | 'finished';
  at: number;
  /** Active time when this round began. */
  roundAt?: number;
  /** The one-minute warning sounded. */
  warned?: boolean;
  /** Each finished round's time per exercise, in seconds (null: not ticked in that round). */
  exTimes?: (number | null)[][];
  /** This round's time per exercise so far. */
  curTimes?: (number | null)[];
  /** Active time when the current exercise began (the round's start or the last tick). */
  exAt?: number;
  /** The current timed exercise reached its time (its two beeps sounded). */
  exBeeped?: boolean;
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
    return {
      ...common,
      mode: 'amrap',
      capMs: routine.timeCap * 60_000,
      rounds: 0,
      roundTimes: [],
      exTimes: [],
      curTimes: plan.map(() => null),
      ticks: plan.map(() => false),
      phase: 'ready',
      at: now,
    };
  return { ...common, mode: 'sets', ex: 0, log: plan.map(() => []), phase: 'ready', at: now, restFor: 0 };
}

const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

/** Start set (sets mode, also during a rest) or Start (AMRAP). */
export function startSet(s: Session, now: number): Session {
  if (s.mode === 'amrap')
    return s.phase === 'ready' ? { ...s, phase: 'running', at: active(s, now), roundAt: active(s, now), exAt: active(s, now) } : s;
  return s.phase === 'ready' || s.phase === 'rest' ? { ...s, phase: 'set', at: active(s, now), beeped: false } : s;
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

/** What a skipped set logs. */
export const SKIPPED = '–';

/** Done set: logs the set's time (or `what`) and moves on. */
export function doneSet(s: Session, now: number, what?: string): Session {
  if (s.mode !== 'sets' || s.phase === 'finished') return s;
  return advance(logged(s, what ?? clock(setElapsed(s, now))), now);
}

/** Skip this set: logs – and goes straight to the next set, with no rest; after an exercise's last set, to the next exercise. */
export function skipSet(s: Session, now: number): Session {
  if (s.mode !== 'sets' || s.phase === 'finished') return s;
  const next = advance(logged(s, SKIPPED), now);
  return next.phase === 'finished' ? next : { ...next, phase: 'ready', restFor: 0 };
}

/** Tapping an exercise in the list: it becomes the current one, ready (not when all its sets are done). */
export function jumpTo(s: Session, i: number, now: number): Session {
  if (s.mode !== 'sets' || s.phase === 'finished' || !s.plan[i] || s.log[i].length >= s.plan[i].sets) return s;
  return { ...s, ex: i, phase: 'ready', at: active(s, now), restFor: 0 };
}

/** Something worth saving: a set done (not only skipped), or an AMRAP round or exercise ticked. */
export function hasProgress(s: Session): boolean {
  if (s.mode === 'amrap') return s.rounds > 0 || s.ticks.some(Boolean);
  return s.log.some((l) => l.some((v) => v !== SKIPPED));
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
export function tickExercise(s: Session, i: number, now: number): Session {
  if (s.mode !== 'amrap' || s.phase === 'finished') return s;
  const t = active(s, now);
  const on = !s.ticks[i];
  const ticks = s.ticks.map((v, j) => (j === i ? on : v));
  // Ticking records the time since the exercise before (or the round's start); unticking forgets it.
  const curTimes = (s.curTimes ?? s.plan.map(() => null)).map((v, j) =>
    j !== i ? v : on && s.phase === 'running' ? Math.round((t - (s.exAt ?? s.roundAt ?? s.at)) / 1000) : null,
  );
  const next: AmrapSession = on ? { ...s, ticks, curTimes, exAt: t, exBeeped: false } : { ...s, ticks, curTimes };
  return ticks.every(Boolean) ? roundDone(next, now) : next;
}

/** The exercise being done now: the first one not ticked this round. */
export function currentExercise(s: Session): number {
  return s.mode === 'amrap' ? s.ticks.findIndex((v) => !v) : s.ex;
}

/** Seconds on the current AMRAP exercise (since the last tick or the round's start). */
export function exerciseElapsed(s: Session, now: number): number {
  if (s.mode !== 'amrap' || s.phase !== 'running') return 0;
  return Math.max(0, Math.floor((active(s, now) - (s.exAt ?? s.roundAt ?? s.at)) / 1000));
}

/** An AMRAP exercise's time in the last finished round and its average over the finished rounds. */
export function exerciseStats(s: Session, i: number): { last: number | null; avg: number | null } {
  if (s.mode !== 'amrap') return { last: null, avg: null };
  const times = (s.exTimes ?? []).map((r) => r[i]).filter((v): v is number => typeof v === 'number');
  if (!times.length) return { last: null, avg: null };
  return { last: times[times.length - 1], avg: Math.round(times.reduce((a, b) => a + b, 0) / times.length) };
}

/** "Round N done": the round counts with its time, and the next one starts. */
export function addRound(s: Session, now: number): Session {
  return s.mode === 'amrap' && s.phase !== 'finished' ? roundDone(s, now) : s;
}

function roundDone(s: AmrapSession, now: number): AmrapSession {
  const t = active(s, now);
  const took = s.phase === 'running' ? Math.round((t - (s.roundAt ?? s.at)) / 1000) : 0;
  const cur = s.curTimes ?? s.plan.map(() => null);
  return {
    ...s,
    rounds: s.rounds + 1,
    roundTimes: [...(s.roundTimes ?? []), took],
    exTimes: [...(s.exTimes ?? []), cur],
    curTimes: s.plan.map(() => null),
    ticks: s.ticks.map(() => false),
    roundAt: t,
    exAt: t,
    exBeeped: false,
  };
}

/** Seconds into this AMRAP round. */
export function roundElapsed(s: Session, now: number): number {
  if (s.mode !== 'amrap' || s.phase !== 'running') return 0;
  return Math.max(0, Math.floor((active(s, now) - (s.roundAt ?? s.at)) / 1000));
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

/** What time alone changes: a rest that ran out → ready; a held exercise's time reached → beeped;
 *  an AMRAP's last minute → warned; its cap ran out → finished. The provider beeps on each. */
export function tick(s: Session, now: number): Session {
  if (s.mode === 'sets' && s.phase === 'rest' && restLeft(s, now) === 0) return { ...s, phase: 'ready', at: s.at + s.restFor * 1000 };
  if (s.mode === 'sets' && s.phase === 'set' && !s.beeped) {
    const target = s.plan[s.ex]?.target;
    if (target && setElapsed(s, now) >= target) return { ...s, beeped: true };
  }
  if (s.mode === 'amrap' && s.phase === 'running') {
    const left = amrapLeft(s, now);
    if (left === 0) return finish(s, now);
    if (left <= 60 && !s.warned) return { ...s, warned: true };
    const target = s.plan[currentExercise(s)]?.target;
    if (target && !s.exBeeped && exerciseElapsed(s, now) >= target) return { ...s, exBeeped: true };
  }
  return s;
}

/** What goes onto the workout task: minutes (pauses left out), and the sets log or the rounds. */
export function result(s: Session, now: number): { minutes: number; setsLog?: string[]; done?: number; rounds?: number } {
  const minutes = Math.max(1, Math.round(((s.ended ?? active(s, now)) - s.started) / 60_000));
  if (s.mode === 'amrap') {
    const times = s.roundTimes ?? [];
    // One line per exercise across the rounds (this round's ticked ones too), then the round times.
    const lines = s.plan
      .map((x, i) => {
        const thisRound = s.curTimes?.[i];
        const vals = [...(s.exTimes ?? []).map((r) => r[i]), ...(typeof thisRound === 'number' ? [thisRound] : [])];
        if (!vals.some((v) => typeof v === 'number')) return '';
        return `${x.name}: ${vals.map((v) => (typeof v === 'number' ? clock(v) : SKIPPED)).join(', ')}`;
      })
      .filter(Boolean);
    if (times.length) lines.push(`Rounds: ${times.map(clock).join(', ')}`);
    return { minutes, rounds: s.rounds, ...(lines.length ? { setsLog: lines } : {}) };
  }
  const setsLog = s.plan.map((x, i) => (s.log[i].length ? `${x.name}: ${s.log[i].join(', ')}` : '')).filter(Boolean);
  const done = s.log.flat().filter((v) => v !== SKIPPED && v !== 'skipped').length;
  return { minutes, setsLog, done };
}

/** How many beeps a step of time calls for: 2 when a rest or a held exercise's time ends, 1 at an
 *  AMRAP's last minute, 3 when its time is up (obsidian_glass's timer). */
export function beepsFor(prev: Session, next: Session): number {
  if (prev === next) return 0;
  if (next.mode === 'amrap' && prev.mode === 'amrap') {
    if (next.phase === 'finished' && prev.phase === 'running') return 3;
    if (next.warned && !prev.warned) return 1;
    if (next.exBeeped && !prev.exBeeped) return 2;
    return 0;
  }
  if (next.mode === 'sets' && prev.mode === 'sets') {
    if (prev.phase === 'rest' && next.phase === 'ready') return 2;
    if (next.beeped && !prev.beeped) return 2;
  }
  return 0;
}
