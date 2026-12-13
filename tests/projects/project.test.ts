import type { IndexEntry } from '../../src/data/fileIndex';
import { budgetTotals, nextUp, projectProgress, toProject, withProjectStatus } from '../../src/projects/project';
import type { Task } from '../../src/tasks/task';

const entry = (fields: Record<string, unknown>): IndexEntry =>
  ({ fields, body: '', path: 'projects/p.md', folder: 'projects' }) as unknown as IndexEntry;
const P = toProject(entry({ id: 'P', name: 'Kitchen', status: 'active' }));

const task = (id: string, x: Partial<Task> = {}): Task =>
  ({
    id,
    title: id,
    status: 'open',
    priority: 'normal',
    dependsOn: [],
    checklist: [],
    focusMinutes: 0,
    body: '',
    path: '',
    project: 'P',
    ...x,
  }) as Task;

test('toProject reads the fields with defaults', () => {
  const p = toProject(
    entry({ id: 'P', name: 'Kitchen', milestones: [{ name: 'Order', date: '2026-12-20' }], budget: [{ item: 'Oven', price: 900 }] }),
  );
  expect(p.status).toBe('active');
  expect(p.currency).toBe('Kč');
  expect(p.milestones).toEqual([{ name: 'Order', date: '2026-12-20', done: false }]);
  expect(p.budget).toEqual([{ item: 'Oven', price: 900, status: 'Planned' }]);
});

test('progress: 2 done of 5 tasks → 40 %; no tasks → 0 %', () => {
  const tasks = [
    task('a', { status: 'done' }),
    task('b', { status: 'done' }),
    task('c'),
    task('d'),
    task('e'),
    task('x', { project: 'other' }),
  ];
  expect(projectProgress(P, tasks)).toEqual({ done: 2, total: 5, percent: 40 });
  expect(projectProgress(P, [])).toEqual({ done: 0, total: 0, percent: 0 });
});

test('nextUp puts the overdue task first and returns 3', () => {
  const now = new Date(2026, 11, 8, 9, 0);
  const tasks = [
    task('later', { due: '2026-12-20' }),
    task('nodate', { title: 'a no date' }),
    task('soon', { due: '2026-12-10' }),
    task('late', { due: '2026-12-01' }),
    task('planned', { planned: '2026-12-09' }),
    task('done', { status: 'done', due: '2026-11-01' }),
  ];
  expect(nextUp(P, tasks, now).map((t) => t.id)).toEqual(['late', 'soon', 'later']);
});

test('budgetTotals: 1000 Paid + 500 Ordered + 250 Planned → total 1750, paid 1000, left 750', () => {
  const p = toProject(
    entry({
      id: 'P',
      name: 'Kitchen',
      budget: [
        { item: 'Oven', price: 1000, status: 'Paid' },
        { item: 'Tap', price: 500, status: 'Ordered' },
        { item: 'Paint', price: 250, status: 'Planned' },
      ],
    }),
  );
  expect(budgetTotals(p)).toEqual({ total: 1750, paid: 1000, left: 750 });
});

test('milestone and budget rows keep their id; rows from older files without one load as before', () => {
  const p = toProject(
    entry({
      id: 'P',
      name: 'Kitchen',
      milestones: [{ id: 'M1', name: 'Order', done: true }, { name: 'Fit' }],
      budget: [
        { id: 'B1', item: 'Oven', price: 900, status: 'Paid' },
        { item: 'Tap', price: 50 },
      ],
    }),
  );
  expect(p.milestones).toEqual([
    { id: 'M1', name: 'Order', done: true },
    { name: 'Fit', done: false },
  ]);
  expect(p.budget).toEqual([
    { id: 'B1', item: 'Oven', price: 900, status: 'Paid' },
    { item: 'Tap', price: 50, status: 'Planned' },
  ]);
});

test('withProjectStatus done sets finished once; reopening removes it', () => {
  const done = withProjectStatus({ name: 'x' }, 'done', '2026-12-13');
  expect(done).toEqual({ name: 'x', status: 'done', finished: '2026-12-13' });
  expect(withProjectStatus(done, 'done', '2026-12-20').finished).toBe('2026-12-13');
  expect(withProjectStatus(done, 'active', '2026-12-20')).toEqual({ name: 'x', status: 'active' });
});
