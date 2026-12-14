import type { DayFields } from '../../src/days/dayFields';
import {
  isTraining,
  metricSummary,
  recentWorkouts,
  routineUse,
  workoutStats,
  workoutTasks,
  TRAINING_WORDS,
} from '../../src/fitness/fitnessStats';
import type { Task } from '../../src/tasks/task';

const days = (o: Record<string, DayFields>) => new Map(Object.entries(o));
const ticked = { 'habit-workout': true };
const task = (x: Partial<Task>): Task =>
  ({
    id: x.title ?? 't',
    title: 't',
    status: 'open',
    priority: 'normal',
    dependsOn: [],
    checklist: [],
    focusMinutes: 0,
    setsLog: [],
    body: '',
    path: '',
    ...x,
  }) as Task;

test('workoutStats: week from Monday, month, 30 days; the streak may start yesterday', () => {
  const byKey = days({
    '2026-11-20': ticked,
    '2026-12-01': ticked,
    '2026-12-13': ticked, // Sunday: last week
    '2026-12-14': ticked, // Monday
    '2026-12-15': ticked,
    '2026-12-16': { weight: 80 }, // today, started but no workout yet
  });
  expect(workoutStats(byKey, '2026-12-16')).toEqual({ week: 2, month: 4, d30: 5, streak: 3 });
  expect(workoutStats(days({ '2026-12-14': ticked }), '2026-12-16').streak).toBe(0); // yesterday missing ends it
});

test('metricSummary: days with no value are left out; change is null without last week', () => {
  const byKey = days({
    '2026-12-10': { weight: 82 },
    '2026-12-12': { weight: 81 },
    '2026-12-14': { weight: 80 },
    '2026-12-16': { weight: 79 },
    '2026-12-15': { sleep: 7 },
  });
  const w = metricSummary(byKey, 'weight', '2026-12-16');
  expect(w.latest).toBe(79);
  expect(w.avg7).toBeCloseTo(80.5); // 82, 81, 80, 79 (10–16 Dec)
  expect(w.change).toBeNull(); // nothing on 3–9 Dec
  expect(w.bars).toHaveLength(14);
  expect(w.bars[13]).toBe(79);
  expect(w.bars[12]).toBeNull();
  const withLastWeek = metricSummary(days({ '2026-12-05': { weight: 84 }, '2026-12-16': { weight: 80 } }), 'weight', '2026-12-16');
  expect(withLastWeek.change).toBe(-4);
  expect(metricSummary(days({}), 'steps', '2026-12-16')).toMatchObject({ latest: null, avg7: null, change: null });
});

test('workoutTasks and routineUse count done workout tasks only, newest first', () => {
  const all = [
    task({ title: 'a', routine: 'R', status: 'done', completed: '2026-12-10', rounds: 5 }),
    task({ title: 'b', routine: 'R', status: 'done', completed: '2026-12-14', rounds: 7 }),
    task({ title: 'c', routine: 'R', status: 'open', planned: '2026-12-18' }),
    task({ title: 'd', routine: 'S', status: 'done', completed: '2026-12-15' }),
    task({ title: 'e', status: 'done', completed: '2026-12-15' }),
  ];
  expect(workoutTasks(all).map((t) => t.title)).toEqual(['c', 'd', 'b', 'a']);
  const use = routineUse(all, 'R');
  expect(use.timesDone).toBe(2);
  expect(use.bestRounds).toBe(7);
  expect(use.last8.map((t) => t.title)).toEqual(['b', 'a']);
  expect(routineUse(all, 'S').bestRounds).toBeNull();
});

test('recentWorkouts: ticked days or done workout tasks, newest first, with routine and notes', () => {
  const byKey = days({ '2026-12-14': { ...ticked, 'how-workout': 'Felt strong' }, '2026-12-12': ticked });
  const tasks = [task({ title: 'Legs', routine: 'R', status: 'done', completed: '2026-12-15' })];
  expect(recentWorkouts(byKey, tasks, (id) => (id === 'R' ? 'Legs' : undefined), '2026-12-16')).toEqual([
    { day: '2026-12-15', routine: 'Legs' },
    { day: '2026-12-14', notes: 'Felt strong' },
    { day: '2026-12-12' },
  ]);
});

test('isTraining matches the words in titles, any case', () => {
  expect(TRAINING_WORDS).toEqual(['gym', 'workout', 'běh', 'plavání', 'jóga']);
  expect(isTraining('Plavání s dětmi', TRAINING_WORDS)).toBe(true);
  expect(isTraining('GYM', TRAINING_WORDS)).toBe(true);
  expect(isTraining('Porada', TRAINING_WORDS)).toBe(false);
  expect(isTraining('Porada', [])).toBe(false);
});
