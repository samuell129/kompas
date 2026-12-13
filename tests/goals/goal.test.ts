import { stringify } from 'yaml';
import type { IndexEntry } from '../../src/data/fileIndex';
import { parseNote } from '../../src/model/note';
import { mergeNote } from '../../src/sync/merge';
import { recordHref } from '../../src/records/recordHref';
import { parsePeriod } from '../../src/reviews/period';
import { addItem, removeItem, tickItem } from '../../src/tasks/lists';
import { goalProgress, goalsInPeriod, goalsOfYear, KR_KEYS, toGoal, withGoalStatus, type Goal } from '../../src/goals/goal';

const entry = (fields: Record<string, unknown>): IndexEntry =>
  ({ localId: 'l', fields, body: '', path: 'goals/g.md', folder: 'goals', type: 'goal' }) as IndexEntry;
const goal = (x: Partial<Goal>): Goal => ({ id: x.name ?? 'g', name: 'g', year: 2026, status: 'active', keyResults: [], ...x });

test('toGoal reads fields; no year → year of created; no status → active', () => {
  const g = toGoal(
    entry({
      id: 'G',
      name: 'Run a marathon',
      area: 'personal',
      created: '2025-03-01T10:00:00',
      why: 'health',
      'kr-01A': '10 km',
      'krDone-01A': true,
    }),
  );
  expect(g).toMatchObject({ id: 'G', name: 'Run a marathon', area: 'personal', year: 2025, status: 'active', why: 'health' });
  expect(g.keyResults).toEqual([{ key: '01A', text: '10 km', done: true }]);
  expect(toGoal(entry({ id: 'G', name: 'x', year: 2026, quarter: '2026-Q4', status: 'done', progress: 40 }))).toMatchObject({
    year: 2026,
    quarter: '2026-Q4',
    status: 'done',
    progress: 40,
  });
  expect(toGoal(entry({ id: 'G', name: 'x', year: 2026, status: 'weird' })).status).toBe('active');
});

test('goalProgress: 2 of 3 key results → 67; none → progress 40 → 40; none and no progress → 0; 140 → 100', () => {
  const krs = [
    { key: 'a', text: 'a', done: true },
    { key: 'b', text: 'b', done: true },
    { key: 'c', text: 'c', done: false },
  ];
  expect(goalProgress(goal({ keyResults: krs, progress: 10 }))).toBe(67);
  expect(goalProgress(goal({ progress: 40 }))).toBe(40);
  expect(goalProgress(goal({}))).toBe(0);
  expect(goalProgress(goal({ progress: 140 }))).toBe(100);
  expect(goalProgress(goal({ progress: -5 }))).toBe(0);
});

test('deleting every key result falls back to progress (Review Focus 5)', () => {
  let f: Record<string, unknown> = { id: 'G', name: 'x', year: 2026, progress: 30 };
  f = addItem(f, 'one', '01A', KR_KEYS);
  f = tickItem(f, '01A', true, KR_KEYS);
  expect(goalProgress(toGoal(entry(f)))).toBe(100);
  f = removeItem(f, '01A', KR_KEYS);
  expect(goalProgress(toGoal(entry(f)))).toBe(30);
});

test('ticking different key results on two devices merges (mergeNote on kr-/krDone- fields)', () => {
  const fm = (x: Record<string, unknown>) => `---\n${stringify(x)}---\n`;
  const base = { id: 'G', type: 'goal', name: 'x', 'kr-01A': 'a', 'kr-01B': 'b' };
  const r = mergeNote(fm(base), fm({ ...base, 'krDone-01A': true }), fm({ ...base, 'krDone-01B': true }));
  expect(r.ok).toBe(true);
  if (r.ok) expect(parseNote(r.content).extra).toMatchObject({ 'krDone-01A': true, 'krDone-01B': true });
});

test('withGoalStatus done sets achieved once; active removes it', () => {
  const done = withGoalStatus({ name: 'x' }, 'done', '2026-12-13');
  expect(done).toEqual({ name: 'x', status: 'done', achieved: '2026-12-13' });
  expect(withGoalStatus({ ...done }, 'done', '2026-12-20').achieved).toBe('2026-12-13');
  expect(withGoalStatus(done, 'active', '2026-12-20')).toEqual({ name: 'x', status: 'active' });
  expect(withGoalStatus(done, 'dropped', '2026-12-20')).toEqual({ name: 'x', status: 'dropped' });
});

test('goalsOfYear orders whole year, Q1..Q4, by name, and filters by area', () => {
  const gs = [
    goal({ name: 'b-q4', quarter: '2026-Q4', area: 'work' }),
    goal({ name: 'z-year', area: 'personal' }),
    goal({ name: 'a-q1', quarter: '2026-Q1', area: 'personal' }),
    goal({ name: 'a-year', area: 'work' }),
    goal({ name: 'old', year: 2025 }),
  ];
  expect(goalsOfYear(gs, 2026).map((g) => g.name)).toEqual(['a-year', 'z-year', 'a-q1', 'b-q4']);
  expect(goalsOfYear(gs, 2026, 'personal').map((g) => g.name)).toEqual(['z-year', 'a-q1']);
});

test('goalsInPeriod(2026-Q4) has the 2026 whole-year goals and 2026-Q4 ones, not Q3 or dropped', () => {
  const gs = [
    goal({ name: 'year' }),
    goal({ name: 'q4', quarter: '2026-Q4' }),
    goal({ name: 'q3', quarter: '2026-Q3' }),
    goal({ name: 'dropped', status: 'dropped' }),
    goal({ name: 'other year', year: 2025 }),
  ];
  expect(goalsInPeriod(gs, parsePeriod('2026-Q4')!).map((g) => g.name)).toEqual(['year', 'q4']);
  expect(goalsInPeriod(gs, parsePeriod('2026')!).map((g) => g.name)).toEqual(['year', 'q3', 'q4']);
});

test('recordHref of a goals/ entry is /goal/<id>', () => {
  expect(recordHref(entry({ id: 'G1' }))).toBe('/goal/G1');
});
