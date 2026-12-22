// What the project timeline (spec 8.6) draws, worked out from the project and its tasks: one bar per
// task with a date, the milestones with a date, and an arrow from each task to the tasks waiting on it.
import { addDays, dayKey } from '../days/dates';
import { dateOf, timeOf, type Task } from '../tasks/task';
import { tasksOf, type Project } from './project';

export interface TimelineRow {
  taskId: string;
  title: string;
  from: string;
  to: string;
  done: boolean;
}

export interface TimelineData {
  range: { from: string; to: string };
  rows: TimelineRow[];
  milestones: { name: string; date: string; done: boolean }[];
  /** `from` must be finished before `to` can start (`to` depends on `from`). */
  arrows: { from: string; to: string }[];
  /** True when the dates span more than MAX_DAYS: only the part around today is drawn. */
  clipped?: boolean;
  /** The project's due day (any time of day dropped), for its red line. */
  dueDay?: string;
}

const PAD_DAYS = 2;
/** The longest range drawn (a mistyped year would otherwise draw thousands of columns). */
export const MAX_DAYS = 400;

/** The day a task's planned time plus its duration ends on ("2026-12-20 23:00" + 2 h → 2026-12-21). */
function endDay(planned: string, duration?: number): string {
  const day = dateOf(planned);
  const time = timeOf(planned);
  if (!duration) return day;
  const [h, m] = (time ?? '00:00').split(':').map(Number);
  const extraDays = Math.floor((h * 60 + m + duration - 1) / (24 * 60)); // ending exactly at midnight stays on the day
  return addDays(day, extraDays);
}

function row(t: Task): TimelineRow | null {
  if (!t.planned && !t.due) return null;
  const from = dateOf(t.planned ?? t.due!);
  let to = t.due ? dateOf(t.due) : endDay(t.planned!, t.duration);
  if (to < from) to = from; // a due date before the planned one: show the planned day only
  return { taskId: t.id, title: t.title, from, to, done: t.status === 'done' };
}

export function timelineRows(p: Project, tasks: Task[], now: Date): TimelineData {
  const mine = tasksOf(p, tasks);
  const rows = mine
    .map(row)
    .filter((r): r is TimelineRow => r !== null)
    .sort((a, b) => (a.from === b.from ? a.title.localeCompare(b.title) : a.from < b.from ? -1 : 1));
  const milestones = p.milestones.filter((m) => !!m.date).map((m) => ({ name: m.name, date: dateOf(m.date!), done: m.done }));

  const shown = new Set(rows.map((r) => r.taskId));
  const arrows = mine
    .filter((t) => shown.has(t.id))
    .flatMap((t) => t.dependsOn.filter((d) => shown.has(d)).map((d) => ({ from: d, to: t.id })));

  const days = [
    dayKey(now),
    ...rows.flatMap((r) => [r.from, r.to]),
    ...milestones.map((m) => m.date),
    ...(p.start ? [dateOf(p.start)] : []),
    ...(p.due ? [dateOf(p.due)] : []),
  ].sort();
  const first = addDays(days[0], -PAD_DAYS);
  const wanted = addDays(days[days.length - 1], PAD_DAYS);
  // Too long to draw whole: as much of the past as fits, once today and what comes next have their room.
  const ahead = addDays(dayKey(now), MAX_DAYS / 2);
  const latest = addDays(wanted < ahead ? wanted : ahead, 1 - MAX_DAYS);
  const from = latest > first ? latest : first;
  const last = addDays(from, MAX_DAYS - 1);
  return {
    range: { from, to: wanted > last ? last : wanted },
    rows,
    milestones,
    arrows,
    clipped: wanted > last || from > first,
    dueDay: p.due ? dateOf(p.due) : undefined,
  };
}
