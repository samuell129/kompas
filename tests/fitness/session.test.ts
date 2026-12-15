import type { Routine } from '../../src/fitness/routine';
import {
  addRest,
  addRound,
  amrapLeft,
  doneSet,
  beepsFor,
  currentExercise,
  exerciseElapsed,
  exerciseStats,
  finish,
  hasProgress,
  jumpTo,
  pauseSession,
  restLeft,
  result,
  resumeSession,
  setElapsed,
  skipRest,
  skipSet,
  startSession,
  startSet,
  tick,
  tickExercise,
  type AmrapSession,
  type SetsSession,
} from '../../src/fitness/session';

const T0 = Date.UTC(2026, 11, 14, 17, 0);
const S = 1000;
const routine = (x: Partial<Routine> = {}): Routine => ({
  id: 'R',
  name: 'Legs',
  type: '',
  length: '',
  difficulty: '',
  equipment: '',
  format: 'sets',
  timeCap: 20,
  exercises: [
    { key: 'a', name: 'Squat', sets: 2, reps: '12', rest: 60, note: '', media: '', pos: 0 },
    { key: 'b', name: 'Plank', sets: 1, reps: '45 s', rest: 0, note: 'Flat back', media: 'https://x.test/p.gif', pos: 1 },
  ],
  ...x,
});

test('a sets session walks set → rest → set → next exercise → finished', () => {
  let s = startSession(routine(), '2026-12-14', T0, 'TASK') as SetsSession;
  expect(s).toMatchObject({ mode: 'sets', routineId: 'R', name: 'Legs', taskId: 'TASK', day: '2026-12-14', ex: 0, phase: 'ready' });
  expect(s.plan[1]).toMatchObject({ name: 'Plank', sets: 1, target: 45, rest: 0, note: 'Flat back', media: 'https://x.test/p.gif' });
  s = startSet(s, T0) as SetsSession;
  expect(s.phase).toBe('set');
  expect(setElapsed(s, T0 + 30 * S)).toBe(30);
  s = doneSet(s, T0 + 30 * S) as SetsSession;
  expect(s).toMatchObject({ phase: 'rest', ex: 0, restFor: 60 });
  expect(s.log[0]).toEqual(['0:30']); // every set logs its time (obsidian_glass timer)
  s = tick(startSet(s, T0 + 40 * S), T0 + 40 * S) as SetsSession; // a set can start before the rest is over
  expect(s.phase).toBe('set');
  s = doneSet(s, T0 + 70 * S) as SetsSession;
  expect(s).toMatchObject({ phase: 'rest', ex: 1 }); // rest after the last Squat set, then Plank
  s = tick(s, T0 + 131 * S) as SetsSession; // the rest ran out
  expect(s.phase).toBe('ready');
  s = doneSet(startSet(s, T0 + 131 * S), T0 + 176 * S) as SetsSession;
  expect(s.phase).toBe('finished');
  expect(s.log).toEqual([['0:30', '0:30'], ['0:45']]);
});

test('rest: 20 s into 60 s leaves 40; +15 s makes 55; Skip rest goes to the next set', () => {
  let s = doneSet(startSet(startSession(routine(), 'd', T0), T0), T0) as SetsSession;
  expect(restLeft(s, T0 + 20 * S)).toBe(40);
  s = addRest(s, 15) as SetsSession;
  expect(restLeft(s, T0 + 20 * S)).toBe(55);
  s = skipRest(s, T0 + 20 * S) as SetsSession;
  expect(s.phase).toBe('ready');
});

test('a pause stops every clock: 30 s paused does not shorten the rest or count in the minutes', () => {
  let s = doneSet(startSet(startSession(routine(), 'd', T0), T0), T0) as SetsSession;
  s = pauseSession(s, T0 + 10 * S) as SetsSession;
  expect(restLeft(s, T0 + 25 * S)).toBe(50);
  s = resumeSession(s, T0 + 40 * S) as SetsSession;
  expect(restLeft(s, T0 + 40 * S)).toBe(50);
  expect(tick(s, T0 + 80 * S).phase).toBe('rest'); // only 40 s of rest have passed
  expect(result(finish(s, T0 + 150 * S), T0 + 150 * S).minutes).toBe(2); // 150 s − 30 s paused
});

test('Skip this set logs – and goes straight to the next set, no rest; result lists the set times', () => {
  let s = startSession(routine(), 'd', T0) as SetsSession;
  s = skipSet(s, T0) as SetsSession;
  expect(s).toMatchObject({ phase: 'ready', ex: 0 });
  expect(s.log[0]).toEqual(['–']);
  s = doneSet(startSet(s, T0), T0 + 20 * S) as SetsSession;
  const r = result(finish(s, T0 + 60 * S), T0 + 60 * S);
  expect(r).toEqual({ minutes: 1, setsLog: ['Squat: –, 0:20'], done: 1 });
});

test('skipping the last set of an exercise moves to the next one, ready, with no rest', () => {
  let s = doneSet(startSet(startSession(routine(), 'd', T0), T0), T0 + 10 * S) as SetsSession;
  s = skipSet(skipRest(s, T0 + 10 * S), T0 + 10 * S) as SetsSession;
  expect(s).toMatchObject({ phase: 'ready', ex: 1 });
});

test('tapping an exercise in the list jumps to it, unless all its sets are done', () => {
  let s = startSet(startSession(routine(), 'd', T0), T0) as SetsSession;
  s = jumpTo(s, 1, T0 + 5 * S) as SetsSession;
  expect(s).toMatchObject({ ex: 1, phase: 'ready' });
  s = doneSet(startSet(s, T0 + 5 * S), T0 + 50 * S) as SetsSession; // Plank done
  expect(jumpTo(s, 1, T0 + 60 * S)).toBe(s);
});

test('a held exercise marks the moment its time is reached, once (for the two beeps)', () => {
  let s = startSession(routine(), 'd', T0) as SetsSession;
  s = startSet(jumpTo(s, 1, T0), T0) as SetsSession;
  expect(tick(s, T0 + 44 * S)).toBe(s);
  s = tick(s, T0 + 45 * S) as SetsSession;
  expect(s.beeped).toBe(true);
  expect(tick(s, T0 + 50 * S)).toBe(s);
});

test('Stop keeps a workout with something done and discards an untouched one', () => {
  const s = startSession(routine(), 'd', T0);
  expect(hasProgress(s)).toBe(false);
  expect(hasProgress(skipSet(s, T0))).toBe(false); // only skipped sets
  expect(hasProgress(doneSet(startSet(s, T0), T0 + 5 * S))).toBe(true);
});

test('AMRAP: the countdown runs from Start, ticking every exercise or + Round counts a round with its time, the cap finishes it', () => {
  let s = startSession(routine({ format: 'amrap', timeCap: 10 }), 'd', T0) as AmrapSession;
  expect(s).toMatchObject({ mode: 'amrap', phase: 'ready', rounds: 0, roundTimes: [], ticks: [false, false] });
  expect(amrapLeft(s, T0 + 60 * S)).toBe(600);
  s = startSet(s, T0) as AmrapSession;
  expect(amrapLeft(s, T0 + 60 * S)).toBe(540);
  s = tickExercise(s, 0, T0 + 100 * S) as AmrapSession;
  expect(s.ticks).toEqual([true, false]);
  s = tickExercise(s, 1, T0 + 190 * S) as AmrapSession;
  expect(s).toMatchObject({ rounds: 1, roundTimes: [190], ticks: [false, false] });
  s = addRound(s, T0 + 370 * S) as AmrapSession;
  expect(s).toMatchObject({ rounds: 2, roundTimes: [190, 180] });
  expect(tick(s, T0 + 539 * S)).toBe(s);
  s = tick(s, T0 + 540 * S) as AmrapSession; // 1 minute left: one warning
  expect(s.warned).toBe(true);
  expect(tick(s, T0 + 599 * S)).toBe(s);
  const end = tick(s, T0 + 600 * S);
  expect(end.phase).toBe('finished');
  expect(result(end, T0 + 700 * S)).toEqual({
    minutes: 10,
    rounds: 2,
    setsLog: ['Squat: 1:40, –', 'Plank: 1:30, –', 'Rounds: 3:10, 3:00'],
  });
});

test('beeps as the obsidian_glass timer: 2 when a rest or a hold ends, 1 at one minute left, 3 when AMRAP ends', () => {
  const sets = startSession(routine(), 'd', T0) as SetsSession;
  const rest = doneSet(startSet(sets, T0), T0 + 10 * S);
  expect(beepsFor(rest, tick(rest, T0 + 70 * S))).toBe(2);
  const plank = startSet(jumpTo(sets, 1, T0), T0);
  expect(beepsFor(plank, tick(plank, T0 + 45 * S))).toBe(2);
  const am = startSet(startSession(routine({ format: 'amrap', timeCap: 10 }), 'd', T0), T0);
  const warned = tick(am, T0 + 540 * S);
  expect(beepsFor(am, warned)).toBe(1);
  expect(beepsFor(warned, tick(warned, T0 + 600 * S))).toBe(3);
  expect(beepsFor(am, am)).toBe(0);
});

describe('AMRAP exercise times (owner, 2026-12-15)', () => {
  const am = () => startSet(startSession(routine({ format: 'amrap', timeCap: 10 }), 'd', T0), T0) as AmrapSession;

  test("each tick records the time since the one before; the round keeps every exercise's time", () => {
    let s = am();
    expect(currentExercise(s)).toBe(0);
    expect(exerciseElapsed(s, T0 + 12 * S)).toBe(12);
    s = tickExercise(s, 0, T0 + 41 * S) as AmrapSession;
    expect(s.curTimes).toEqual([41, null]);
    expect(currentExercise(s)).toBe(1);
    expect(exerciseElapsed(s, T0 + 50 * S)).toBe(9);
    s = tickExercise(s, 1, T0 + 99 * S) as AmrapSession; // Plank held 58 s, the round counts
    expect(s).toMatchObject({ rounds: 1, roundTimes: [99], exTimes: [[41, 58]], curTimes: [null, null] });
    expect(currentExercise(s)).toBe(0);
    expect(exerciseElapsed(s, T0 + 100 * S)).toBe(1);
  });

  test("last and average of an exercise over this workout's finished rounds", () => {
    let s = am();
    s = tickExercise(tickExercise(s, 0, T0 + 40 * S), 1, T0 + 90 * S) as AmrapSession; // 40, 50
    s = tickExercise(tickExercise(s, 0, T0 + 134 * S), 1, T0 + 180 * S) as AmrapSession; // 44, 46
    expect(exerciseStats(s, 0)).toEqual({ last: 44, avg: 42 });
    expect(exerciseStats(s, 1)).toEqual({ last: 46, avg: 48 });
    expect(exerciseStats(am(), 0)).toEqual({ last: null, avg: null });
  });

  test('a timed exercise beeps twice at its time, once, and keeps counting until ticked', () => {
    let s = tickExercise(am(), 0, T0 + 30 * S) as AmrapSession; // Plank (45 s) is current from 0:30
    expect(tick(s, T0 + 74 * S)).toBe(s);
    const reached = tick(s, T0 + 75 * S) as AmrapSession;
    expect(beepsFor(s, reached)).toBe(2);
    expect(tick(reached, T0 + 80 * S)).toBe(reached);
    s = tickExercise(reached, 1, T0 + 81 * S) as AmrapSession;
    expect(s.exTimes).toEqual([[30, 51]]);
    expect(s.exBeeped).toBe(false);
  });

  test('the result lists each exercise across rounds, then the round times', () => {
    let s = am();
    s = tickExercise(tickExercise(s, 0, T0 + 40 * S), 1, T0 + 90 * S) as AmrapSession;
    s = tickExercise(s, 0, T0 + 134 * S) as AmrapSession; // round 2 half done
    expect(result(finish(s, T0 + 150 * S), T0 + 150 * S).setsLog).toEqual(['Squat: 0:40, 0:44', 'Plank: 0:50', 'Rounds: 1:30']);
  });
});
