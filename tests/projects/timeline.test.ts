import type { IndexEntry } from '../../src/data/fileIndex';
import { toProject } from '../../src/projects/project';
import { timelineRows } from '../../src/projects/timelineData';
import type { Task } from '../../src/tasks/task';

const now = new Date(2026, 11, 8, 9, 0);
const project = (fields: Record<string, unknown>) =>
  toProject({ fields: { id: 'P', name: 'Kitchen', ...fields }, body: '', path: 'projects/kitchen.md', folder: 'projects' } as unknown as IndexEntry);
const task = (id: string, x: Partial<Task> = {}): Task =>
  ({ id, title: id, status: 'open', priority: 'normal', dependsOn: [], checklist: [], focusMinutes: 0, body: '', path: '', project: 'P', ...x }) as Task;

test('timelineRows: dated tasks become rows, undated ones are left out, the range includes today and the due date', () => {
  const p = project({ start: '2026-12-10', due: '2026-12-31', milestones: [{ name: 'Order', date: '2026-12-15' }, { name: 'No date' }] });
  const tl = timelineRows(
    p,
    [
      task('b', { planned: '2026-12-12', due: '2026-12-14' }),
      task('a', { due: '2026-12-11' }),
      task('c', { planned: '2026-12-20 23:00', duration: 120 }), // ends after midnight: the next day
      task('d', { planned: '2026-12-22' }),
      task('nodate'),
      task('other', { project: 'Q', due: '2026-12-12' }),
    ],
    now,
  );
  expect(tl.rows.map((r) => [r.taskId, r.from, r.to])).toEqual([
    ['a', '2026-12-11', '2026-12-11'],
    ['b', '2026-12-12', '2026-12-14'],
    ['c', '2026-12-20', '2026-12-21'],
    ['d', '2026-12-22', '2026-12-22'],
  ]);
  expect(tl.milestones).toEqual([{ name: 'Order', date: '2026-12-15', done: false }]);
  expect(tl.range).toEqual({ from: '2026-12-06', to: '2027-01-02' }); // today 12-08 and due 12-31, padded by 2 days
});

test('an arrow joins a task to the task it depends on, both in the project', () => {
  const p = project({});
  const tl = timelineRows(
    p,
    [task('a', { due: '2026-12-10' }), task('b', { due: '2026-12-12', dependsOn: ['a', 'gone', 'x'] }), task('x', { project: 'Q', due: '2026-12-11' })],
    now,
  );
  expect(tl.arrows).toEqual([{ from: 'a', to: 'b' }]);
});
