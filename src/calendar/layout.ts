// Where events and tasks go on the calendars (spec 8.10): a day's items, multi-day bars in a week row,
// side-by-side columns for overlapping events, and the hours a day's grid needs. Pure, so it is tested.
import { dateOf, endTime, timeOf, type Task } from '../tasks/task';
import { eventDays, type CalEvent } from './event';

export interface DayItem {
  kind: 'event' | 'task';
  id: string;
  title: string;
  /** "HH:mm" on this day, or null for all-day events and tasks without a time. */
  time: string | null;
  end?: string;
  color?: string;
  calendarId?: string;
  event?: CalEvent;
  task?: Task;
}

/** The area filter value for "All but Work". */
export const NOT_WORK = 'not-work';

/** Whether something in `area` passes the area filter (none, one area, or All but Work). */
export function areaMatches(filter: string | undefined, area: string | undefined): boolean {
  if (!filter) return true;
  if (filter === NOT_WORK) return area !== 'work';
  return area === filter;
}

export interface DayFilter {
  area?: string;
  /** Also draw finished dated tasks (struck through on the month grid). */
  done?: boolean;
  tasks: boolean;
  events: boolean;
  areaOf: (calendarId: string) => string | undefined;
}

const DEFAULT_TASK_MINUTES = 30;

/** The day of a task on the calendars: its planned day, else its due day. */
const taskWhen = (t: Task) => t.planned ?? t.due;

/** A task drawn on calendars: open, dated, and not already copied into an event (Make event). */
export const onCalendar = (t: Task) => t.status !== 'done' && !t.eventId && !!taskWhen(t);

function eventItem(e: CalEvent, day: string): DayItem {
  const item: DayItem = { kind: 'event', id: e.id, title: e.title, time: null, color: e.color, calendarId: e.calendarId, event: e };
  if (!e.allDay) {
    item.time = dateOf(e.start) === day ? e.start.slice(11, 16) : '00:00';
    item.end = dateOf(e.end) === day ? e.end.slice(11, 16) : '24:00';
  }
  return item;
}

function taskItem(t: Task): DayItem {
  const when = taskWhen(t)!;
  const time = timeOf(when);
  const item: DayItem = { kind: 'task', id: t.id, title: t.title, time, task: t };
  if (time) item.end = endTime(when, t.duration ?? DEFAULT_TASK_MINUTES) ?? undefined;
  return item;
}

/** The day's events and tasks: all-day and untimed first (events before tasks), then by time. */
export function dayItems(day: string, events: CalEvent[], tasks: Task[], f: DayFilter): DayItem[] {
  const out: DayItem[] = [];
  if (f.events) {
    for (const e of events) {
      if (!areaMatches(f.area, f.areaOf(e.calendarId))) continue;
      if (eventDays(e).includes(day)) out.push(eventItem(e, day));
    }
  }
  if (f.tasks) {
    for (const t of tasks) {
      const drawn = onCalendar(t) || (!!f.done && t.status === 'done' && !t.eventId && !!taskWhen(t));
      if (!drawn || dateOf(taskWhen(t)!) !== day) continue;
      if (!areaMatches(f.area, t.area)) continue;
      out.push(taskItem(t));
    }
  }
  const rank = (i: DayItem) => (i.time === null ? (i.kind === 'event' ? 0 : 1) : 2);
  return out.sort((a, b) => rank(a) - rank(b) || (a.time ?? '').localeCompare(b.time ?? ''));
}

/** An event drawn as a bar across days (all-day or multi-day) rather than as a line in a day. */
export const isBarEvent = (e: CalEvent) => e.allDay || eventDays(e).length > 1; // 20:00–00:00 stays a line in its day

export interface Bar {
  event: CalEvent;
  col: number;
  span: number;
  lane: number;
}

/** All-day and multi-day events of a week (Monday … Sunday) as bars, cut at the week's ends. */
export function weekBars(week: string[], events: CalEvent[]): Bar[] {
  const bars: Omit<Bar, 'lane'>[] = [];
  for (const e of events) {
    const days = eventDays(e);
    if (!e.allDay && days.length < 2) continue;
    const cols = week.map((d, i) => (days.includes(d) ? i : -1)).filter((i) => i >= 0);
    if (cols.length) bars.push({ event: e, col: cols[0], span: cols[cols.length - 1] - cols[0] + 1 });
  }
  bars.sort((a, b) => a.col - b.col || b.span - a.span);
  const laneEnds: number[] = []; // per lane: the first free column
  return bars.map((b) => {
    let lane = laneEnds.findIndex((free) => free <= b.col);
    if (lane < 0) lane = laneEnds.length;
    laneEnds[lane] = b.col + b.span;
    return { ...b, lane };
  });
}

const minutes = (when: string) => Number(when.slice(11, 13)) * 60 + Number(when.slice(14, 16));

/** Timed events of one day placed in columns, so overlapping ones sit side by side. */
export function overlapColumns(events: CalEvent[]): { event: CalEvent; col: number; cols: number }[] {
  const sorted = [...events].sort((a, b) => a.start.localeCompare(b.start) || b.end.localeCompare(a.end));
  const out: { event: CalEvent; col: number; cols: number }[] = [];
  let cluster: { event: CalEvent; col: number; cols: number }[] = [];
  let colEnds: string[] = [];
  let clusterEnd = '';
  const close = () => {
    for (const c of cluster) c.cols = colEnds.length;
    out.push(...cluster);
    cluster = [];
    colEnds = [];
  };
  for (const e of sorted) {
    if (cluster.length && e.start >= clusterEnd) close();
    let col = colEnds.findIndex((end) => end <= e.start);
    if (col < 0) col = colEnds.length;
    colEnds[col] = e.end;
    clusterEnd = cluster.length ? (e.end > clusterEnd ? e.end : clusterEnd) : e.end;
    cluster.push({ event: e, col, cols: 1 });
  }
  close();
  return out;
}

/** The hours a day's grid shows: 07:00–21:00, grown to fit that day's timed events. */
export function hourRange(events: CalEvent[], day: string): { from: number; to: number } {
  let from = 7;
  let to = 21;
  for (const e of events) {
    if (e.allDay) continue;
    if (dateOf(e.start) === day) from = Math.min(from, Math.floor(minutes(e.start) / 60));
    if (dateOf(e.end) === day) to = Math.max(to, Math.ceil(minutes(e.end) / 60));
    else if (dateOf(e.start) === day) to = 24;
  }
  return { from, to };
}

/** "20 min", "1 h", "1,5 h" between two "HH:mm" times; "" without an end. */
export function durationLabel(from: string, to: string | undefined): string {
  if (!to) return '';
  const m = Number(to.slice(0, 2)) * 60 + Number(to.slice(3, 5)) - (Number(from.slice(0, 2)) * 60 + Number(from.slice(3, 5)));
  if (m <= 0) return '';
  if (m < 60) return `${m} min`;
  return `${String(Math.round((m / 60) * 10) / 10).replace('.', ',')} h`;
}
