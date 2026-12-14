import type { Routine } from '../../src/fitness/routine';
import {
  addRest,
  addRound,
  amrapLeft,
  doneSet,
  finish,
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
  expect(s.log[0]).toEqual(['12']);
  s = tick(startSet(s, T0 + 40 * S), T0 + 40 * S) as SetsSession; // a set can start before the rest is over
  expect(s.phase).toBe('set');
  s = doneSet(s, T0 + 70 * S) as SetsSession;
  expect(s).toMatchObject({ phase: 'rest', ex: 1 }); // rest after the last Squat set, then Plank
  s = tick(s, T0 + 131 * S) as SetsSession; // the rest ran out
  expect(s.phase).toBe('ready');
  s = doneSet(startSet(s, T0 + 131 * S), T0 + 176 * S) as SetsSession;
  expect(s.phase).toBe('finished');
  expect(s.log).toEqual([['12', '12'], ['0:45']]);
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

test('Skip set logs "skipped" and moves on; result lists the sets', () => {
  let s = startSession(routine(), 'd', T0) as SetsSession;
  s = skipSet(s, T0) as SetsSession;
  expect(s.log[0]).toEqual(['skipped']);
  s = doneSet(startSet(skipRest(s, T0), T0), T0 + 20 * S, '10') as SetsSession;
  const r = result(finish(s, T0 + 60 * S), T0 + 60 * S);
  expect(r).toEqual({ minutes: 1, setsLog: ['Squat: skipped, 10'], done: 1 });
});

test('AMRAP: the countdown runs from Start, ticking every exercise or + Round counts a round, the cap finishes it', () => {
  let s = startSession(routine({ format: 'amrap', timeCap: 10 }), 'd', T0) as AmrapSession;
  expect(s).toMatchObject({ mode: 'amrap', phase: 'ready', rounds: 0, ticks: [false, false] });
  expect(amrapLeft(s, T0 + 60 * S)).toBe(600);
  s = startSet(s, T0) as AmrapSession;
  expect(amrapLeft(s, T0 + 60 * S)).toBe(540);
  s = tickExercise(s, 0) as AmrapSession;
  expect(s.ticks).toEqual([true, false]);
  s = tickExercise(s, 1) as AmrapSession;
  expect(s).toMatchObject({ rounds: 1, ticks: [false, false] });
  s = addRound(s) as AmrapSession;
  expect(s.rounds).toBe(2);
  expect(tick(s, T0 + 599 * S).phase).toBe('running');
  const end = tick(s, T0 + 600 * S);
  expect(end.phase).toBe('finished');
  expect(result(end, T0 + 700 * S)).toEqual({ minutes: 10, rounds: 2 });
});
