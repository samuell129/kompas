import { cellLines } from '../../src/calendar/MonthView';
import type { DayItem } from '../../src/calendar/layout';

const ev = (id: string): DayItem => ({ kind: 'event', id, title: id, time: '10:00' });
const task = (id: string, status = 'open'): DayItem => ({ kind: 'task', id, title: id, time: null, task: { status } as never });

test('everything fits: every line shows', () => {
  expect(cellLines([ev('a'), task('t')], 4, false)).toMatchObject({ more: 0, lines: [{ kind: 'item' }, { kind: 'item' }] });
});

test('too many: the tasks fold into one line, overdue on a past day', () => {
  const out = cellLines([ev('a'), ev('b'), task('t1'), task('t2'), task('t3')], 3, true);
  expect(out.more).toBe(0);
  expect(out.lines[2]).toEqual({ kind: 'tasks', count: 3, overdue: true, allDone: false });
});

test('all tasks done: "tasks done"; still too many: "+N more"', () => {
  const done = cellLines([ev('a'), task('t1', 'done'), task('t2', 'done')], 2, true);
  expect(done.lines[1]).toMatchObject({ kind: 'tasks', allDone: true, overdue: false });
  const full = cellLines([ev('a'), ev('b'), ev('c'), ev('d'), task('t1'), task('t2')], 3, false);
  expect(full.lines).toHaveLength(2);
  expect(full.more).toBe(3);
});
