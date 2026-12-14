import { stringify } from 'yaml';
import type { IndexEntry } from '../../src/data/fileIndex';
import { parseNote } from '../../src/model/note';
import { mergeNote } from '../../src/sync/merge';
import {
  editExercise,
  estimateMinutes,
  mediaKind,
  moveExercise,
  removeExercise,
  secondsOf,
  toRoutine,
  withExercise,
  type Exercise,
} from '../../src/fitness/routine';

const entry = (fields: Record<string, unknown>): IndexEntry =>
  ({ localId: 'l', fields, body: '', path: 'routines/r.md', folder: 'routines', type: 'routine' }) as IndexEntry;
const ex = (x: Partial<Exercise>): Exercise => ({ key: 'k', name: 'x', sets: 3, reps: '12', rest: 60, note: '', media: '', pos: 0, ...x });

test('toRoutine reads every field, clamps sets and time cap, sorts exercises by pos', () => {
  const r = toRoutine(
    entry({
      id: 'R',
      name: 'Legs',
      routineType: 'Strength',
      length: '45 min',
      difficulty: 'Medium',
      equipment: 'Kettlebell',
      format: 'sets',
      timeCap: 90,
      'exercise-B': { name: 'Lunge', sets: 50, reps: '10', rest: 30, pos: 1 },
      'exercise-A': { name: 'Squat', sets: 0, reps: '12', pos: 0, media: 'https://x.test/a.gif' },
    }),
  );
  expect(r).toMatchObject({ id: 'R', name: 'Legs', type: 'Strength', length: '45 min', difficulty: 'Medium', equipment: 'Kettlebell' });
  expect(r.format).toBe('sets');
  expect(r.timeCap).toBe(60);
  expect(r.exercises.map((e) => [e.key, e.name, e.sets, e.rest])).toEqual([
    ['A', 'Squat', 1, 60],
    ['B', 'Lunge', 20, 30],
  ]);
  expect(r.exercises[0].media).toBe('https://x.test/a.gif');
});

test('defaults: time cap 20; AMRAP when the format or the type says so', () => {
  expect(toRoutine(entry({ id: 'R', name: 'x' })).timeCap).toBe(20);
  expect(toRoutine(entry({ id: 'R', name: 'x' })).format).toBe('sets');
  expect(toRoutine(entry({ id: 'R', name: 'x', format: 'AMRAP' })).format).toBe('amrap');
  expect(toRoutine(entry({ id: 'R', name: 'x', routineType: 'AMRAP 20' })).format).toBe('amrap');
  expect(toRoutine(entry({ id: 'R', name: 'x', timeCap: 2 })).timeCap).toBe(5);
});

test('secondsOf reads times, not rep counts', () => {
  expect(secondsOf('45 s')).toBe(45);
  expect(secondsOf('45s')).toBe(45);
  expect(secondsOf('1 min')).toBe(60);
  expect(secondsOf('1:30')).toBe(90);
  expect(secondsOf('12')).toBeNull();
  expect(secondsOf('')).toBeNull();
});

test('estimateMinutes: each set ~40 s or its time, plus the rest', () => {
  expect(estimateMinutes([ex({ sets: 3, reps: '12', rest: 60 }), ex({ sets: 2, reps: '45 s', rest: 30 })])).toBe(8);
  expect(estimateMinutes([])).toBe(0);
});

test('add, edit, move and remove keep the other exercises', () => {
  let f: Record<string, unknown> = { id: 'R', name: 'x' };
  f = withExercise(f, { name: 'A', sets: 3, reps: '12', rest: 60, note: '', media: '', pos: 0 }, 'a');
  f = withExercise(f, { name: 'B', sets: 3, reps: '12', rest: 60, note: '', media: '', pos: 0 }, 'b');
  expect(toRoutine(entry(f)).exercises.map((e) => e.name)).toEqual(['A', 'B']); // a new one goes last
  f = editExercise(f, 'a', { name: 'A2', sets: 4 });
  expect(toRoutine(entry(f)).exercises[0]).toMatchObject({ name: 'A2', sets: 4 });
  f = moveExercise(f, 'b', -1);
  expect(toRoutine(entry(f)).exercises.map((e) => e.name)).toEqual(['B', 'A2']);
  expect(moveExercise(f, 'b', -1)).toEqual(f); // already first
  f = removeExercise(f, 'b');
  expect(toRoutine(entry(f)).exercises.map((e) => e.name)).toEqual(['A2']);
});

test('two devices: one renames exercise A, the other adds B; the merge keeps both', () => {
  const fm = (x: Record<string, unknown>) => `---\n${stringify(x)}---\n`;
  const base = withExercise(
    { id: 'R', type: 'routine', name: 'x' },
    { name: 'A', sets: 3, reps: '12', rest: 60, note: '', media: '', pos: 0 },
    'a',
  );
  const pc = editExercise(base, 'a', { name: 'Squat' });
  const phone = withExercise(base, { name: 'B', sets: 2, reps: '10', rest: 30, note: '', media: '', pos: 0 }, 'b');
  const r = mergeNote(fm(base), fm(pc), fm(phone));
  expect(r.ok).toBe(true);
  if (!r.ok) return;
  const merged = toRoutine(entry({ ...parseNote(r.content).extra, id: 'R', name: 'x' }));
  expect(merged.exercises.map((e) => e.name)).toEqual(['Squat', 'B']);
});

test('mediaKind: https videos and images only', () => {
  expect(mediaKind('https://x.test/a.mp4')).toBe('video');
  expect(mediaKind('https://x.test/a.webm?x=1')).toBe('video');
  expect(mediaKind('https://x.test/a.gif')).toBe('image');
  expect(mediaKind('http://x.test/a.gif')).toBeNull();
  expect(mediaKind('')).toBeNull();
});

test('an explicit format beats a type that says AMRAP (the Sets / AMRAP switch wins)', () => {
  const e = (fields: Record<string, unknown>) =>
    ({ fields: { id: 'R', name: 'X', ...fields } }) as unknown as Parameters<typeof toRoutine>[0];
  expect(toRoutine(e({ routineType: 'AMRAP' })).format).toBe('amrap');
  expect(toRoutine(e({ routineType: 'AMRAP', format: 'sets' })).format).toBe('sets');
  expect(toRoutine(e({ format: 'AMRAP' })).format).toBe('amrap');
});
