import type { CalEvent } from '../../src/calendar/event';
import type { Goal } from '../../src/goals/goal';
import type { Project } from '../../src/projects/project';
import type { Task } from '../../src/tasks/task';
import { areaCounts, dayStreak, journalAnswered, streakText, upcomingEvents } from '../../src/areas/areaStats';

const started = { 'habit-run': true };
const map = (o: Record<string, Record<string, unknown>>) => new Map(Object.entries(o));
const task = (id: string, x: Partial<Task> = {}): Task =>
  ({ id, title: id, status: 'open', priority: 'normal', dependsOn: [], checklist: [], focusMinutes: 0, body: '', path: '', ...x }) as Task;
const project = (id: string, x: Partial<Project> = {}): Project =>
  ({ id, name: id, status: 'active', milestones: [], budget: [], currency: 'Kč', body: '', path: '', ...x }) as Project;
const goal = (name: string, x: Partial<Goal> = {}): Goal => ({ id: name, name, year: 2026, status: 'active', keyResults: [], ...x });
const ev = (id: string, start: string, end: string, allDay = true): CalEvent => ({ id, calendarId: 'c', title: id, start, end, allDay });

test('dayStreak counts back from today when today started', () => {
  expect(dayStreak(map({ '2026-12-13': started, '2026-12-12': started, '2026-12-11': started, '2026-12-09': started }), '2026-12-13')).toBe(
    3,
  );
});

test('dayStreak counts from yesterday when today has not started (Review Focus 4)', () => {
  expect(dayStreak(map({ '2026-12-12': started, '2026-12-11': started, '2026-12-10': started }), '2026-12-13')).toBe(3);
  expect(dayStreak(map({ '2026-12-13': { verse: 'x' }, '2026-12-12': started }), '2026-12-13')).toBe(1);
});

test('a missing or unstarted day ends the streak; a day with only verse is not started', () => {
  expect(dayStreak(map({ '2026-12-13': started, '2026-12-12': { verse: 'x' }, '2026-12-11': started }), '2026-12-13')).toBe(1);
  expect(dayStreak(map({ '2026-12-11': started }), '2026-12-13')).toBe(0);
  expect(dayStreak(new Map(), '2026-12-13')).toBe(0);
});

test('journalAnswered ignores blank answers and answers to removed questions', () => {
  const qs = [
    { id: 'a', text: 'A' },
    { id: 'b', text: 'B' },
    { id: 'c', text: 'C' },
  ];
  expect(journalAnswered({ 'journal-a': 'yes', 'journal-b': '  ', 'journal-gone': 'old' }, qs)).toBe(1);
  expect(journalAnswered(null, qs)).toBe(0);
});

test('areaCounts counts only that area; done tasks and on-hold projects are left out; overdue ⊂ open', () => {
  const now = new Date(2026, 11, 13, 9, 0);
  const tasks = [
    task('a', { area: 'personal', due: '2026-12-01' }),
    task('b', { area: 'personal' }),
    task('c', { area: 'personal', status: 'done', due: '2026-12-01' }),
    task('d', { area: 'work', due: '2026-12-01' }),
  ];
  const projects = [
    project('p', { area: 'personal' }),
    project('q', { area: 'personal', status: 'on hold' }),
    project('r', { area: 'work' }),
  ];
  const goals = [
    goal('g', { area: 'personal' }),
    goal('h', { area: 'personal', status: 'done' }),
    goal('i', { area: 'personal', year: 2025 }),
    goal('j', { area: 'work' }),
  ];
  expect(areaCounts('personal', tasks, projects, goals, now)).toEqual({ goals: 1, openTasks: 2, overdue: 1, projects: 1 });
  expect(areaCounts('work', tasks, projects, goals, now)).toEqual({ goals: 1, openTasks: 1, overdue: 1, projects: 1 });
});

test('upcomingEvents keeps a multi-day event that started yesterday and drops one in 8 days', () => {
  const events = [
    ev('in 8', '2026-12-21', '2026-12-22'),
    ev('tomorrow 9', '2026-12-14 09:00', '2026-12-14 10:00', false),
    ev('since yesterday', '2026-12-12', '2026-12-15'),
    ev('last week', '2026-12-05', '2026-12-06'),
    ev('kept out', '2026-12-14', '2026-12-15'),
  ];
  const got = upcomingEvents(events, '2026-12-13', 7, (e) => e.id !== 'kept out').map((e) => e.id);
  expect(got).toEqual(['since yesterday', 'tomorrow 9']);
});

test('streakText says "No streak yet" instead of "0-day streak"', () => {
  expect(streakText(0)).toBe('No streak yet');
  expect(streakText(3)).toBe('3-day streak');
});
