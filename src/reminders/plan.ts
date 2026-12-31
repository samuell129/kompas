// What rings and when (docs/superpowers/specs/2026-12-31-reminders-design.md). A task keeps its choice in two fields:
//   remind: off | at | 10m | 1h | day (18:00 the day before) | week (08:00 a week before) | own (only remindAt);
//     none: a task with a time follows Settings, one with only a day is counted in the morning message
//   remindAt: "YYYY-MM-DD HH:mm", a time of its own, or where the reminder was put off to
import { WEB_REDIRECT } from '../config';
import { addDays, dayKey, isRealDate, parseKey } from '../days/dates';
import { dateOf, listGroup, timeOf, whenLabel, type Task } from '../tasks/task';
import { BEFORE, type ReminderSettings } from './settings';

export { BEFORE, DEFAULT_REMINDERS, readReminders, type ReminderSettings } from './settings';

export interface Reminder {
  at: number;
  title: string;
  body: string;
  url: string;
  tag: string;
}

const MORNING = '08:00';
const EVENING = '18:00';
/** Mornings set ahead, should Kompas stay closed. */
const MORNINGS = 14;

export const TIMED = [...BEFORE, { value: 'day', label: `The day before, ${EVENING}` }];
export const DATED = [
  { value: 'at', label: `On the day at ${MORNING}` },
  { value: 'day', label: `The day before, ${EVENING}` },
  { value: 'week', label: `A week before, ${MORNING}` },
];

/** "YYYY-MM-DD" and "HH:mm" as a moment; null when the day does not exist. */
function moment(day: string, time: string): number | null {
  if (!isRealDate(day)) return null;
  const [h, m] = time.split(':').map(Number);
  const d = parseKey(day);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m).getTime();
}

type Dates = Pick<Task, 'due' | 'planned'>;
/** The date a reminder goes by: a time to start, else a time it is due, else a day. */
export const remindDate = (t: Dates): string | undefined => [t.planned, t.due].find((w) => w && timeOf(w)) ?? t.due ?? t.planned;

export const remindRule = (t: Task, s: ReminderSettings): string => {
  const date = remindDate(t);
  return t.remind ?? (date && timeOf(date) && s.tasks ? s.before : 'off');
};

function ruleTime(t: Task, s: ReminderSettings): number | null {
  const date = remindDate(t);
  if (!date) return null;
  const day = dateOf(date);
  const time = timeOf(date);
  switch (remindRule(t, s)) {
    case 'at':
      return moment(day, time ?? MORNING);
    case '10m':
    case '1h': {
      const from = time && moment(day, time);
      return from ? from - (remindRule(t, s) === '1h' ? 60 : 10) * 60_000 : null;
    }
    case 'day':
      return isRealDate(day) ? moment(addDays(day, -1), EVENING) : null;
    case 'week':
      return isRealDate(day) ? moment(addDays(day, -7), MORNING) : null;
    default:
      return null;
  }
}

/** When the task rings next, in ms; null when it does not. */
export function reminderAt(t: Task, s: ReminderSettings, now: Date): number | null {
  if (t.status === 'done') return null;
  const own = t.remindAt ? moment(dateOf(t.remindAt), timeOf(t.remindAt) ?? MORNING) : null;
  return [own, ruleTime(t, s)].find((at) => at !== null && at > now.getTime()) ?? null;
}

const clock = (at: number) => {
  const d = new Date(at);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};
export const stamp = (at: number): string => `${dayKey(new Date(at))} ${clock(at)}`;

/** The reminder goes by a time of its own: one picked, or put off to one still to come. */
export const ownTime = (t: Task, now: Date): boolean => t.remind === 'own' || (!!t.remindAt && t.remindAt > stamp(now.getTime()));

/** The words on the task's Remind line. */
export function remindLabel(t: Task, s: ReminderSettings, now: Date): string {
  if (t.remindAt && ownTime(t, now)) return whenLabel(t.remindAt, now);
  const rule = remindRule(t, s);
  const date = remindDate(t);
  const timed = !!date && !!timeOf(date);
  if (rule === 'off' && date && !timed && s.morning) return 'In the morning message';
  return (timed ? TIMED : DATED).find((o) => o.value === rule)?.label ?? 'None';
}

const cut = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

/** Everything to ring from now on, the soonest first. */
export function planReminders(tasks: Task[], s: ReminderSettings, now: Date): Reminder[] {
  const out: Reminder[] = [];
  for (const t of tasks) {
    const at = reminderAt(t, s, now);
    if (at === null) continue;
    const date = remindDate(t);
    out.push({
      at,
      title: cut(t.title, 200),
      body: date ? `${date === t.planned ? 'Planned' : 'Deadline'}: ${whenLabel(date, new Date(at))}` : '',
      url: `${WEB_REDIRECT}task/${encodeURIComponent(t.id)}?reminder=${clock(at)}`,
      tag: t.id,
    });
  }
  if (s.morning) {
    const today = dayKey(now);
    for (let i = 0; i < MORNINGS; i++) {
      const at = moment(addDays(today, i), s.at);
      if (at === null || at <= now.getTime()) continue;
      const open = tasks.filter((t) => t.status !== 'done');
      const group = (g: string) => open.filter((t) => listGroup(t, new Date(at)) === g);
      const day = group('today');
      const late = group('overdue').length;
      if (!day.length) continue;
      out.push({
        at,
        title: `${day.length} ${day.length === 1 ? 'task' : 'tasks'} today${late ? `, ${late} overdue` : ''}`,
        body: cut(day.map((t) => cut(t.title, 60)).join(', '), 200),
        url: `${WEB_REDIRECT}tasks`,
        tag: 'morning',
      });
    }
  }
  return out.sort((a, b) => a.at - b.at);
}
