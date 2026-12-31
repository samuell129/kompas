// Tasks (spec 8.1, 8.5): what a task file holds and the rules every task screen shares.
//
// A task is tasks/<slug of the title>.md with `type: task` and these fields:
//   id (ULID), title, status: open | active ("In progress") | waiting | done
//   priority: high | normal | low, area: personal | work (old records may say god)
//   due, planned: "YYYY-MM-DD" or "YYYY-MM-DD HH:mm" (local time), duration (minutes)
//   completed: "YYYY-MM-DD" (set when done), project (id), linked (id of any record)
//   dependsOn (list of task ids), checklist: one field per item, check-<ulid>: text and checked-<ulid>: true
//     (like the To buy list, so two devices ticking or adding items merge instead of conflicting)
//   repeat, repeatFrom, repeatOf: a repeating task (repeating.ts)
//   remind, remindAt: its reminder (reminders/plan.ts)
//   focusMinutes, focusLast ("YYYY-MM-DD"), source (URL, when made from the Inbox)
// The description is the file's body. Empty values are not written.
// Derived, never stored: overdue, blocked, the board column, the list group.
import type { IndexEntry } from '../data/fileIndex';
import { CHECK_KEYS, keyedItems, type ListItem } from './lists';
import { addDays, dayKey, parseKey, weekDays } from '../days/dates';
import { parseRepeat, repeatLabel } from '../days/repeat';
import type { RecordFields } from '../records/records';

export type TaskStatus = 'open' | 'active' | 'waiting' | 'done';
export type Priority = 'high' | 'normal' | 'low';
export type Column = 'todo' | 'active' | 'waiting' | 'done';
export type ListGroup = 'overdue' | 'today' | 'week' | 'later' | 'nodate';

export type ChecklistItem = ListItem;

export interface Task {
  id: string;
  title: string;
  status: TaskStatus;
  priority: Priority;
  area?: string;
  due?: string;
  planned?: string;
  duration?: number;
  completed?: string;
  project?: string;
  linked?: string;
  dependsOn: string[];
  checklist: ChecklistItem[];
  focusMinutes: number;
  focusLast?: string;
  source?: string;
  /** After Make event: the Google event's id and its calendar (spec 8.5). */
  eventId?: string;
  eventCalendar?: string;
  /** A workout task (spec 8.12): its routine's id and, once finished, the session's result. */
  routine?: string;
  minutes?: number;
  rounds?: number;
  setsLog: string[];
  /** The rule it repeats by, when it can be read, and "done" when the next one counts from the day it was done. */
  repeat?: string;
  repeatFrom?: string;
  /** Its reminder (reminders/plan.ts). */
  remind?: string;
  remindAt?: string;
  body: string;
  path: string;
}

export const DURATIONS = [15, 30, 45, 60, 90, 120, 180, 240, 480];

/** 45 → "45 min", 60 → "1 h", 90 → "1 h 30". */
export function durationLabel(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} h ${m}` : `${h} h`;
}

const str = (v: unknown): string | undefined => (v === undefined || v === null || v === '' ? undefined : String(v));
const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);

/** The checklist as stored in a file's fields, in the order the items were added. */
export const checklistOf = (fields: RecordFields): ChecklistItem[] => keyedItems(fields, CHECK_KEYS);

/** The dependency ids as stored in a file. */
export const dependsOnOf = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : []);

export function toTask(e: IndexEntry): Task {
  const f = e.fields;
  const checklist = checklistOf(f);
  return {
    id: String(f.id ?? e.path),
    title: str(f.title)?.trim() || 'Untitled task',
    status: (str(f.status) as TaskStatus) ?? 'open',
    priority: (str(f.priority) as Priority) ?? 'normal',
    area: str(f.area),
    due: str(f.due),
    planned: str(f.planned),
    duration: num(f.duration),
    completed: str(f.completed),
    project: str(f.project),
    linked: str(f.linked),
    dependsOn: dependsOnOf(f.dependsOn),
    checklist,
    focusMinutes: num(f.focusMinutes) ?? 0,
    focusLast: str(f.focusLast),
    source: str(f.source),
    eventId: str(f.eventId),
    eventCalendar: str(f.eventCalendar),
    routine: str(f.routine),
    minutes: num(f.minutes),
    rounds: num(f.rounds),
    setsLog: Array.isArray(f.setsLog) ? f.setsLog.map(String) : [],
    repeat: parseRepeat(f.repeat) ? str(f.repeat) : undefined,
    repeatFrom: str(f.repeatFrom),
    remind: str(f.remind),
    remindAt: str(f.remindAt),
    body: e.body,
    path: e.path,
  };
}

/** "2026-12-08 14:30" → "2026-12-08". */
export const dateOf = (when: string): string => when.slice(0, 10);
/** "2026-12-08 14:30" → "14:30"; null without a time. */
export const timeOf = (when: string): string | null => (/ \d{2}:\d{2}$/.test(when) ? when.slice(-5) : null);

const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

/** "Today", "Tomorrow", "Yesterday" or "12 Dec", with the time when there is one. */
export function whenLabel(when: string, now: Date): string {
  const day = dateOf(when);
  const today = dayKey(now);
  const diff = Math.round((parseKey(day).getTime() - parseKey(today).getTime()) / 86_400_000);
  const name =
    diff === 0
      ? 'Today'
      : diff === 1
        ? 'Tomorrow'
        : diff === -1
          ? 'Yesterday'
          : parseKey(day).toLocaleDateString('en-GB', {
              day: 'numeric',
              month: 'short',
              ...(day.slice(0, 4) !== today.slice(0, 4) ? { year: 'numeric' } : {}),
            });
  const time = timeOf(when);
  return time ? `${name} ${time}` : name;
}

/** Not done, and due before today, or due today at a time that has passed. */
export function isOverdue(t: Task, now: Date): boolean {
  if (t.status === 'done' || !t.due) return false;
  const today = dayKey(now);
  const day = dateOf(t.due);
  if (day < today) return true;
  const time = timeOf(t.due);
  return day === today && time !== null && time < hhmm(now);
}

/** Some dependency is a task that exists and is not done (a deleted one does not block). */
export function isBlocked(t: Task, byId: Map<string, Task>): boolean {
  return t.dependsOn.some((id) => {
    const d = byId.get(id);
    return d !== undefined && d.status !== 'done';
  });
}

export function boardColumn(t: Task, byId: Map<string, Task>): Column {
  if (t.status === 'done') return 'done';
  if (t.status === 'waiting' || isBlocked(t, byId)) return 'waiting';
  if (t.status === 'active') return 'active';
  return 'todo';
}

/** Done in the last 14 days, newest first, at most 20 (the board's Done column). */
export function doneRecently(tasks: Task[], now: Date): Task[] {
  const from = addDays(dayKey(now), -14);
  return tasks
    .filter((t) => t.status === 'done' && t.completed !== undefined && dateOf(t.completed) >= from)
    .sort((a, b) => (b.completed ?? '').localeCompare(a.completed ?? ''))
    .slice(0, 20);
}

/** Where the List view shows a task, by `due`, else `planned`. "This week" runs to Sunday. */
export function listGroup(t: Task, now: Date): ListGroup {
  const when = t.due ?? t.planned;
  if (!when) return 'nodate';
  if (isOverdue(t, now) || (!t.due && dateOf(when) < dayKey(now))) return 'overdue';
  const today = dayKey(now);
  const day = dateOf(when);
  if (day <= today) return 'today';
  const sunday = weekDays(today)[6];
  return day <= sunday ? 'week' : 'later';
}

/** `projectIds`: the projects that still exist; a task's project counts only if it is one of them. */
export function taskCounts(
  tasks: Task[],
  now: Date,
  projectIds?: Set<string>,
): { open: number; projects: number; overdue: number; dueThisWeek: number; doneThisWeek: number } {
  const week = weekDays(dayKey(now));
  const inWeek = (when?: string) => when !== undefined && dateOf(when) >= week[0] && dateOf(when) <= week[6];
  const open = tasks.filter((t) => t.status !== 'done');
  return {
    open: open.length,
    projects: new Set(open.map((t) => t.project).filter((p): p is string => !!p && (!projectIds || projectIds.has(p)))).size,
    overdue: open.filter((t) => listGroup(t, now) === 'overdue').length,
    dueThisWeek: open.filter((t) => inWeek(t.due)).length,
    doneThisWeek: tasks.filter((t) => t.status === 'done' && inWeek(t.completed)).length,
  };
}

/** Sets the status; done records the day it was completed, any other status forgets it. */
export function withStatus(fields: RecordFields, status: TaskStatus, today: string): RecordFields {
  const next: RecordFields = { ...fields, status };
  if (status === 'done') next.completed = today;
  else delete next.completed;
  return next;
}

/** Would making `taskId` depend on `dependsOnId` close a loop? */
export function wouldLoop(taskId: string, dependsOnId: string, byId: Map<string, Task>): boolean {
  const seen = new Set<string>();
  const stack = [dependsOnId];
  while (stack.length) {
    const id = stack.pop()!;
    if (id === taskId) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    stack.push(...(byId.get(id)?.dependsOn ?? []));
  }
  return false;
}

export function warnings(t: Task, byId: Map<string, Task>): string[] {
  const deps = t.dependsOn.map((id) => byId.get(id)).filter((d): d is Task => d !== undefined && d.status !== 'done');
  const out = deps.map((d) => `Waiting for ${d.title}`);
  if (t.planned) {
    for (const d of deps) if (d.due && dateOf(t.planned) < dateOf(d.due)) out.push(`Planned to start before ${d.title} is due`);
  }
  return out;
}

/** Tasks that wait for `t`. */
export const blocks = (t: Task, all: Task[]): Task[] => all.filter((x) => x.dependsOn.includes(t.id));

/** End time "HH:mm" of a planned start with a time and a duration; null otherwise. */
export function endTime(planned: string, duration?: number): string | null {
  const time = timeOf(planned);
  if (!time || !duration) return null;
  const [h, m] = time.split(':').map(Number);
  const total = (h * 60 + m + duration) % (24 * 60);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** "Every Thursday" for an open task that repeats; a done one no longer does (its next one goes on). */
export function repeatText(t: Task): string | undefined {
  const r = t.status === 'done' ? undefined : parseRepeat(t.repeat);
  return r && repeatLabel(r, (t.due ?? t.planned)?.slice(0, 10), t.repeatFrom === 'done');
}

/** The Tasks area filter "All but Work" (the same value as the Calendar's). */
export const NOT_WORK = 'not-work';

export function matches(
  t: Task,
  filter: { area?: string; project?: string; priority?: string; text?: string; repeating?: boolean },
): boolean {
  if (filter.repeating && !t.repeat) return false;
  if (filter.area === NOT_WORK ? t.area === 'work' : filter.area && t.area !== filter.area) return false;
  if (filter.project && t.project !== filter.project) return false;
  if (filter.priority && t.priority !== filter.priority) return false;
  const q = fold(filter.text?.trim() ?? '');
  if (!q) return true;
  return fold([t.title, t.body, ...t.checklist.map((c) => c.text)].join('\n')).includes(q);
}
