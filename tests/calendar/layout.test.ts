import type { CalEvent } from '../../src/calendar/event';
import { NOT_WORK, dayItems, durationLabel, hourRange, isBarEvent, overlapColumns, weekBars } from '../../src/calendar/layout';
import type { IndexEntry } from '../../src/data/fileIndex';
import { weekDays } from '../../src/days/dates';
import { toTask, type Task } from '../../src/tasks/task';

let n = 0;
function task(fields: Record<string, unknown>): Task {
  const id = String(fields.id ?? `T${++n}`);
  const e: IndexEntry = {
    localId: `L${id}`,
    path: `tasks/${id}.md`,
    folder: 'tasks',
    type: 'task',
    fields: { id, type: 'task', title: id, status: 'open', ...fields },
    body: '',
  };
  return toTask(e);
}
const ev = (id: string, start: string, end: string, calendarId = 'A'): CalEvent => ({
  id,
  calendarId,
  title: id,
  start,
  end,
  allDay: start.length === 10,
});
const all = { tasks: true, events: true, areaOf: (c: string) => (c === 'W' ? 'work' : 'personal') };

test('dayItems: all-day first, then by time; a task with eventId or a done one is not drawn', () => {
  const items = dayItems(
    '2026-12-10',
    [
      ev('late', '2026-12-10 15:00', '2026-12-10 16:00'),
      ev('allday', '2026-12-10', '2026-12-10'),
      ev('early', '2026-12-10 08:00', '2026-12-10 09:00'),
    ],
    [
      task({ id: 'plan', title: 'Plan', planned: '2026-12-10 09:30', duration: 60 }),
      task({ id: 'copied', planned: '2026-12-10 10:00', eventId: 'g1', eventCalendar: 'A' }),
      task({ id: 'done', planned: '2026-12-10', status: 'done' }),
      task({ id: 'untimed', due: '2026-12-10' }),
      task({ id: 'other', planned: '2026-12-11' }),
    ],
    all,
  );
  expect(items.map((i) => i.id)).toEqual(['allday', 'untimed', 'early', 'plan', 'late']);
  expect(items.find((i) => i.id === 'plan')).toMatchObject({ kind: 'task', time: '09:30', end: '10:30' });
  expect(items.find((i) => i.id === 'early')).toMatchObject({ kind: 'event', time: '08:00', end: '09:00', calendarId: 'A' });
});

test('filters: Work shows Work calendars and Work tasks only; Tasks off hides tasks; Events off hides events', () => {
  const events = [ev('mine', '2026-12-10', '2026-12-10'), ev('job', '2026-12-10', '2026-12-10', 'W')];
  const tasks = [
    task({ id: 'home', planned: '2026-12-10', area: 'personal' }),
    task({ id: 'office', planned: '2026-12-10', area: 'work' }),
  ];
  expect(dayItems('2026-12-10', events, tasks, { ...all, area: 'work' }).map((i) => i.id)).toEqual(['job', 'office']);
  expect(dayItems('2026-12-10', events, tasks, { ...all, tasks: false }).map((i) => i.id)).toEqual(['mine', 'job']);
  expect(dayItems('2026-12-10', events, tasks, { ...all, events: false }).map((i) => i.id)).toEqual(['home', 'office']);
});

test('All but Work: everything except Work calendars and Work tasks', () => {
  const events = [ev('mine', '2026-12-10', '2026-12-10'), ev('job', '2026-12-10', '2026-12-10', 'W')];
  const tasks = [
    task({ id: 'home', planned: '2026-12-10', area: 'personal' }),
    task({ id: 'office', planned: '2026-12-10', area: 'work' }),
  ];
  expect(dayItems('2026-12-10', events, tasks, { ...all, area: NOT_WORK }).map((i) => i.id)).toEqual(['mine', 'home']);
});

test('done: with the done option, finished dated tasks are drawn too', () => {
  const tasks = [task({ id: 'open', planned: '2026-12-10' }), task({ id: 'fin', planned: '2026-12-10', status: 'done' })];
  expect(dayItems('2026-12-10', [], tasks, all).map((i) => i.id)).toEqual(['open']);
  expect(dayItems('2026-12-10', [], tasks, { ...all, done: true }).map((i) => i.id)).toEqual(['open', 'fin']);
});

test('durationLabel: minutes under an hour, hours with a decimal comma above', () => {
  expect(durationLabel('17:00', '17:20')).toBe('20 min');
  expect(durationLabel('11:00', '12:00')).toBe('1 h');
  expect(durationLabel('17:00', '18:30')).toBe('1,5 h');
  expect(durationLabel('17:00', undefined)).toBe('');
});

test('a 3-day event is one bar of span 3; two overlapping bars take two lanes; a timed one-day event is no bar', () => {
  const week = weekDays('2026-12-08'); // Mon 7 … Sun 13
  const bars = weekBars(week, [
    ev('trip', '2026-12-08', '2026-12-10'),
    ev('fair', '2026-12-09', '2026-12-09'),
    ev('meeting', '2026-12-09 10:00', '2026-12-09 11:00'),
    ev('night', '2026-12-11 22:00', '2026-12-12 02:00'),
  ]);
  expect(bars.map((b) => [b.event.id, b.col, b.span, b.lane])).toEqual([
    ['trip', 1, 3, 0],
    ['fair', 2, 1, 1],
    ['night', 4, 2, 0],
  ]);
});

test("a bar crossing Sunday is cut at the week's end", () => {
  const bars = weekBars(weekDays('2026-12-08'), [ev('long', '2026-12-12', '2026-12-16')]);
  expect(bars.map((b) => [b.col, b.span])).toEqual([[5, 2]]);
  const next = weekBars(weekDays('2026-12-15'), [ev('long', '2026-12-12', '2026-12-16')]);
  expect(next.map((b) => [b.col, b.span])).toEqual([[0, 3]]);
});

test('three events 9–10, 9:30–11, 10–11 make two columns', () => {
  const cols = overlapColumns([
    ev('a', '2026-12-10 09:00', '2026-12-10 10:00'),
    ev('b', '2026-12-10 09:30', '2026-12-10 11:00'),
    ev('c', '2026-12-10 10:00', '2026-12-10 11:00'),
  ]);
  expect(cols.map((c) => [c.event.id, c.col, c.cols])).toEqual([
    ['a', 0, 2],
    ['b', 1, 2],
    ['c', 0, 2],
  ]);
});

test('an event alone has one column', () => {
  expect(overlapColumns([ev('a', '2026-12-10 09:00', '2026-12-10 10:00')]).map((c) => c.cols)).toEqual([1]);
});

test('hourRange is 7–21, grows to 6–23 for a 06:30 and a 22:15 event', () => {
  expect(hourRange([], '2026-12-10')).toEqual({ from: 7, to: 21 });
  expect(
    hourRange([ev('a', '2026-12-10 06:30', '2026-12-10 07:00'), ev('b', '2026-12-10 22:15', '2026-12-10 22:45')], '2026-12-10'),
  ).toEqual({ from: 6, to: 23 });
});

test('a timed event ending at 00:00 the next day is a line in its day, not a bar', () => {
  const e: CalEvent = { id: 'late', calendarId: 'A', title: 'Late', start: '2026-12-08 20:00', end: '2026-12-09 00:00', allDay: false };
  expect(isBarEvent(e)).toBe(false);
  expect(isBarEvent({ ...e, end: '2026-12-09 01:00' })).toBe(true);
});
