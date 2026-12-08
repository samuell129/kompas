import type { IndexEntry } from '../../src/data/fileIndex';
import {
  blocks, boardColumn, doneRecently, endTime, isBlocked, isOverdue, listGroup, matches, taskCounts, toTask,
  warnings, withStatus, wouldLoop, type Task,
} from '../../src/tasks/task';

const NOON = new Date(2026, 11, 8, 12, 0); // Tuesday
let n = 0;
function task(fields: Record<string, unknown>, body = ''): Task {
  const id = String(fields.id ?? `T${++n}`);
  const e: IndexEntry = { localId: `L${id}`, path: `tasks/${id}.md`, folder: 'tasks', type: 'task', fields: { id, type: 'task', title: id, ...fields }, body };
  return toTask(e);
}
const mapOf = (...ts: Task[]) => new Map(ts.map((t) => [t.id, t]));

test('toTask fills status open and priority normal, and keeps the fields', () => {
  const t = task({ id: 'A', title: 'Order parts', dependsOn: ['B'], 'check-01B': 'y', 'check-01A': 'x', 'checked-01A': true, focusMinutes: 50 });
  expect(t).toMatchObject({ id: 'A', title: 'Order parts', status: 'open', priority: 'normal', dependsOn: ['B'], focusMinutes: 50 });
  expect(t.checklist).toEqual([
    { key: '01A', text: 'x', done: true },
    { key: '01B', text: 'y', done: false },
  ]); // one field per item, in the order added
});

test('due 2026-12-08 14:30 is today at 12:00 and overdue at 15:00; due 2026-12-07 is overdue; a done task never is', () => {
  const t = task({ due: '2026-12-08 14:30' });
  expect(isOverdue(t, NOON)).toBe(false);
  expect(listGroup(t, NOON)).toBe('today');
  expect(isOverdue(t, new Date(2026, 11, 8, 15, 0))).toBe(true);
  expect(listGroup(t, new Date(2026, 11, 8, 15, 0))).toBe('overdue');
  expect(isOverdue(task({ due: '2026-12-07' }), NOON)).toBe(true);
  expect(isOverdue(task({ due: '2026-12-08' }), new Date(2026, 11, 8, 23, 59))).toBe(false);
  expect(isOverdue(task({ due: '2026-12-01', status: 'done' }), NOON)).toBe(false);
});

test('listGroup: due Sunday 2026-12-13 → week; 2026-12-14 → later; planned only → by planned; neither → nodate', () => {
  expect(listGroup(task({ due: '2026-12-13' }), NOON)).toBe('week');
  expect(listGroup(task({ due: '2026-12-14' }), NOON)).toBe('later');
  expect(listGroup(task({ planned: '2026-12-08 09:00' }), NOON)).toBe('today');
  expect(listGroup(task({ planned: '2026-12-11' }), NOON)).toBe('week');
  expect(listGroup(task({}), NOON)).toBe('nodate');
});

test('a task depending on an open task is waiting; on a done or missing task is not', () => {
  const b = task({ id: 'B' });
  const c = task({ id: 'C', status: 'done' });
  const a = task({ id: 'A', dependsOn: ['B'] });
  const a2 = task({ id: 'A2', dependsOn: ['C', 'GONE'] });
  const byId = mapOf(a, a2, b, c);
  expect(isBlocked(a, byId)).toBe(true);
  expect(boardColumn(a, byId)).toBe('waiting');
  expect(isBlocked(a2, byId)).toBe(false);
  expect(boardColumn(a2, byId)).toBe('todo');
  expect(boardColumn(task({ status: 'active' }), byId)).toBe('active');
  expect(boardColumn(task({ status: 'waiting' }), byId)).toBe('waiting');
  expect(boardColumn(c, byId)).toBe('done');
});

test('wouldLoop refuses A→A, and C→A when A→B→C', () => {
  const a = task({ id: 'A', dependsOn: ['B'] });
  const b = task({ id: 'B', dependsOn: ['C'] });
  const c = task({ id: 'C' });
  const byId = mapOf(a, b, c);
  expect(wouldLoop('A', 'A', byId)).toBe(true);
  expect(wouldLoop('C', 'A', byId)).toBe(true);
  expect(wouldLoop('A', 'C', byId)).toBe(false);
});

test('warnings: "Waiting for Order parts" and "Planned to start before Order parts is due"', () => {
  const parts = task({ id: 'P', title: 'Order parts', due: '2026-12-10' });
  const fit = task({ id: 'F', title: 'Fit', dependsOn: ['P'], planned: '2026-12-09' });
  expect(warnings(fit, mapOf(parts, fit))).toEqual(['Waiting for Order parts', 'Planned to start before Order parts is due']);
  expect(warnings(task({ dependsOn: ['P'], planned: '2026-12-11' }), mapOf(parts))).toEqual(['Waiting for Order parts']);
  expect(blocks(parts, [parts, fit]).map((t) => t.id)).toEqual(['F']);
});

test('withStatus done sets completed 2026-12-08; back to open removes it', () => {
  const done = withStatus({ title: 'x', status: 'open' }, 'done', '2026-12-08');
  expect(done).toEqual({ title: 'x', status: 'done', completed: '2026-12-08' });
  expect(withStatus(done, 'open', '2026-12-09')).toEqual({ title: 'x', status: 'open' });
});

test('doneRecently drops tasks completed 15 days ago and keeps at most 20, newest first', () => {
  const old = task({ status: 'done', completed: '2026-11-23' });
  const recent = Array.from({ length: 25 }, (_, i) => task({ status: 'done', completed: `2026-12-0${(i % 8) + 1}` }));
  const out = doneRecently([old, ...recent], NOON);
  expect(out).toHaveLength(20);
  expect(out).not.toContain(old);
  expect(out[0].completed).toBe('2026-12-08');
  expect(doneRecently([task({ status: 'done', completed: '2026-11-24' })], NOON)).toHaveLength(1);
});

test('taskCounts on a fixture of 6 tasks across 2 projects', () => {
  const ts = [
    task({ project: 'P1', due: '2026-12-07' }), // overdue, due this week
    task({ project: 'P1', due: '2026-12-12' }), // due this week
    task({ project: 'P2' }),
    task({}),
    task({ status: 'done', completed: '2026-12-07', project: 'P2' }), // done this week
    task({ status: 'done', completed: '2026-12-06' }), // last week
  ];
  expect(taskCounts(ts, NOON)).toEqual({ open: 4, projects: 2, overdue: 1, dueThisWeek: 2, doneThisWeek: 1 });
});

test('taskCounts: a planned-only task from yesterday is overdue, as in the list', () => {
  const ts = [task({ planned: '2026-12-07' }), task({ planned: '2026-12-09' })];
  expect(listGroup(ts[0], NOON)).toBe('overdue');
  expect(taskCounts(ts, NOON).overdue).toBe(1);
});

test('taskCounts counts only projects that still exist when given their ids', () => {
  const ts = [task({ project: 'P1' }), task({ project: 'GONE' })];
  expect(taskCounts(ts, NOON, new Set(['P1'])).projects).toBe(1);
  expect(taskCounts(ts, NOON).projects).toBe(2);
});

test('endTime("2026-12-08 09:30", 90) is "11:00"; without a time or duration it is null', () => {
  expect(endTime('2026-12-08 09:30', 90)).toBe('11:00');
  expect(endTime('2026-12-08 23:30', 60)).toBe('00:30');
  expect(endTime('2026-12-08', 90)).toBeNull();
  expect(endTime('2026-12-08 09:30')).toBeNull();
});

test('matches "zelezo" finds a task titled "Koupit Železo"; area, project and priority filters', () => {
  const t = task({ title: 'Koupit Železo', area: 'personal', project: 'P1', priority: 'high' }, 'v lékárně');
  expect(matches(t, { text: 'zelezo' })).toBe(true);
  expect(matches(t, { text: 'lekarne' })).toBe(true);
  expect(matches(t, { text: 'milk' })).toBe(false);
  expect(matches(t, { area: 'personal', project: 'P1', priority: 'high' })).toBe(true);
  expect(matches(t, { area: 'work' })).toBe(false);
  expect(matches(t, { priority: 'low' })).toBe(false);
});
