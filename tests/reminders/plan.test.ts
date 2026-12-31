import type { Task } from '../../src/tasks/task';
import { DEFAULT_REMINDERS, planReminders, readReminders, remindLabel, reminderAt } from '../../src/reminders/plan';
import { nextFields, skipped } from '../../src/tasks/repeating';

const NOW = new Date(2026, 11, 31, 12, 0);
const at = (mo: number, d: number, h: number, m = 0, y = 2026) => new Date(y, mo - 1, d, h, m).getTime();
let n = 0;
const task = (f: Partial<Task> = {}): Task =>
  ({ id: `t${++n}`, title: 'Zavolat', status: 'open', priority: 'normal', dependsOn: [], checklist: [], setsLog: [], ...f }) as Task;
const S = DEFAULT_REMINDERS;
const when = (f: Partial<Task>, s = S) => reminderAt(task(f), s, NOW);

test('a task with a time rings by itself, at the planned time before the deadline’s', () => {
  expect(when({ planned: '2026-12-31 14:00' })).toBe(at(12, 31, 14));
  expect(when({ due: '2027-01-02 09:30' })).toBe(at(1, 2, 9, 30, 2027));
  expect(when({ planned: '2026-12-31 14:00', due: '2026-12-31 18:00' })).toBe(at(12, 31, 14));
  expect(when({ planned: '2026-12-31', due: '2026-12-31 18:00' })).toBe(at(12, 31, 18));
});

test('quiet: only a day, no date, done, in the past, or switched off', () => {
  expect(when({ due: '2027-01-02' })).toBeNull();
  expect(when({})).toBeNull();
  expect(when({ planned: '2026-12-31 14:00', status: 'done' })).toBeNull();
  expect(when({ planned: '2026-12-31 11:59' })).toBeNull();
  expect(when({ planned: '2026-12-31 12:00' })).toBeNull();
  expect(when({ planned: '2026-12-31 14:00', remind: 'off' })).toBeNull();
  expect(when({ planned: '2026-12-31 14:00' }, { ...S, tasks: false })).toBeNull();
  expect(when({ planned: 'nonsense' })).toBeNull();
});

test('the task’s own choice', () => {
  const planned = '2027-01-03 14:00';
  expect(when({ planned, remind: '10m' })).toBe(at(1, 3, 13, 50, 2027));
  expect(when({ planned, remind: '1h' })).toBe(at(1, 3, 13, 0, 2027));
  expect(when({ planned, remind: 'day' })).toBe(at(1, 2, 18, 0, 2027));
  expect(when({ planned, remind: 'at' }, { ...S, tasks: false })).toBe(at(1, 3, 14, 0, 2027));
  expect(when({ planned }, { ...S, before: '1h' })).toBe(at(1, 3, 13, 0, 2027));
  // Only a day: in the morning of it.
  expect(when({ due: '2027-01-09', remind: 'at' })).toBe(at(1, 9, 8, 0, 2027));
  expect(when({ due: '2027-01-09', remind: 'day' })).toBe(at(1, 8, 18, 0, 2027));
  expect(when({ due: '2027-01-09', remind: 'week' })).toBe(at(1, 2, 8, 0, 2027));
  expect(when({ due: '2027-01-09', remind: '10m' })).toBeNull(); // the time was taken away since
});

test('a time of its own wins; put off, it rings then and not at the old time', () => {
  expect(when({ planned: '2026-12-31 14:00', remind: 'own', remindAt: '2026-12-31 13:10' })).toBe(at(12, 31, 13, 10));
  expect(when({ planned: '2026-12-31 14:00', remind: 'own', remindAt: '2026-12-31 11:00' })).toBeNull(); // rang already
  expect(when({ planned: '2026-12-31 11:00', remindAt: '2026-12-31 13:00' })).toBe(at(12, 31, 13));
  // Put off once, planned anew since: its rule counts again.
  expect(when({ planned: '2027-01-05 10:00', remindAt: '2026-12-30 10:00' })).toBe(at(1, 5, 10, 0, 2027));
  expect(when({ remind: 'own', remindAt: '2027-01-02' })).toBe(at(1, 2, 8, 0, 2027));
});

test('the next one of a repeating task keeps the rule, not the time of its own', () => {
  const f = { due: '2026-12-31 14:00', repeat: 'every week', remind: '1h', remindAt: '2026-12-31 15:00' };
  for (const make of [nextFields, skipped]) {
    expect(make(f, '2027-01-07')).toMatchObject({ remind: '1h', due: '2027-01-07 14:00' });
    expect(make(f, '2027-01-07').remindAt).toBeUndefined();
    expect(make({ ...f, remind: 'own' }, '2027-01-07').remind).toBeUndefined();
  }
});

const O = 'https://samuell129.github.io/kompas/';
test('the message: the title, what it is about, and the task’s page', () => {
  const t = task({ title: 'x'.repeat(500), planned: '2027-01-01 14:00', remind: 'day' });
  const [m] = planReminders([t], { ...S, morning: false }, NOW);
  expect(m.at).toBe(at(12, 31, 18));
  expect(m.title.length).toBeLessThanOrEqual(200);
  expect(m.body).toBe('Planned: Tomorrow 14:00');
  expect(m.url).toBe(`${O}task/${t.id}?reminder=18:00`);
  expect(planReminders([task({ due: '2026-12-31 14:00' })], { ...S, morning: false }, NOW)[0].body).toBe('Deadline: Today 14:00');
});

test('the morning message counts the day, and leaves an empty day alone', () => {
  const tasks = [
    task({ title: 'A', due: '2027-01-01' }),
    task({ title: 'B', planned: '2027-01-01 10:00', remind: 'off' }),
    task({ title: 'C', due: '2026-12-30' }),
    task({ title: 'D', due: '2027-01-03' }),
    task({ title: 'E', due: '2027-01-01', status: 'done' }),
  ];
  const list = planReminders(tasks, S, NOW);
  expect(list.map((m) => m.at)).toEqual([at(1, 1, 7, 30, 2027), at(1, 3, 7, 30, 2027)]);
  expect(list[0]).toMatchObject({ title: '2 tasks today, 1 overdue', body: 'A, B', url: `${O}tasks` });
  expect(list[1].title).toBe('1 task today, 3 overdue');
  expect(planReminders([task({ due: '2026-12-31' })], S, new Date(2026, 11, 31, 6)).map((m) => m.title)).toEqual(['1 task today']);
  expect(planReminders(tasks, { ...S, morning: false }, NOW)).toEqual([]);
});

test('the soonest come first', () => {
  const list = planReminders([task({ planned: '2027-05-01 10:00' }), task({ planned: '2026-12-31 13:00' })], { ...S, morning: false }, NOW);
  expect(list.map((m) => m.at)).toEqual([at(12, 31, 13), at(5, 1, 10, 0, 2027)]);
});

test('the words on the Remind line', () => {
  const planned = '2027-01-03 14:00';
  expect(remindLabel(task({ planned }), S, NOW)).toBe('At the time');
  expect(remindLabel(task({ planned, remind: '10m' }), S, NOW)).toBe('10 minutes before');
  expect(remindLabel(task({ due: '2027-01-03', remind: 'at' }), S, NOW)).toBe('On the day at 08:00');
  expect(remindLabel(task({ due: '2027-01-03' }), S, NOW)).toBe('In the morning message');
  expect(remindLabel(task({ due: '2027-01-03', remind: 'off' }), S, NOW)).toBe('In the morning message'); // it is counted there
  expect(remindLabel(task({ due: '2027-01-03' }), { ...S, morning: false }, NOW)).toBe('None');
  expect(remindLabel(task({ planned, remind: 'off' }), S, NOW)).toBe('None');
  expect(remindLabel(task({ planned, remindAt: '2027-01-01 09:00' }), S, NOW)).toBe('Tomorrow 09:00');
});

test('settings that cannot be read are the usual ones', () => {
  expect(readReminders(undefined)).toEqual({ tasks: true, before: 'at', morning: true, at: '07:30' });
  expect(readReminders({ tasks: false, before: 'x', morning: 1, at: '25:00' })).toEqual({ ...S, tasks: false });
  expect(readReminders({ before: '1h', at: '06:15' })).toEqual({ ...S, before: '1h', at: '06:15' });
});
