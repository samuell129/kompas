// A Google Calendar event as Kompas shows it (spec section 6). Times use the tasks' format:
// "YYYY-MM-DD" for an all-day event, "YYYY-MM-DD HH:mm" (this device's time) for a timed one.
// An all-day event's `end` is its last day (Google's end date is the day after).
import { addDays } from '../days/dates';

// The helper's shapes (helper/src/google.ts), copied: the app never imports from helper/.
export interface GoogleTime {
  date?: string;
  dateTime?: string;
  timeZone?: string;
}
export interface GoogleEvent {
  id: string;
  calendarId: string;
  summary?: string;
  start: GoogleTime;
  end: GoogleTime;
  location?: string;
  description?: string;
  recurringEventId?: string;
  htmlLink?: string;
}
export type GoogleEventInput = Partial<Pick<GoogleEvent, 'summary' | 'start' | 'end' | 'location' | 'description'>>;

export interface CalEvent {
  id: string;
  calendarId: string;
  title: string;
  start: string;
  end: string;
  allDay: boolean;
  location?: string;
  description?: string;
  recurringEventId?: string;
  color?: string;
  readOnly?: true; // an iCal calendar's event: shown, never edited
}

/** New events are made in this zone, so 09:00 stays 09:00 in Prague across the clock changes. */
export const EVENT_ZONE = 'Europe/Prague';

// Times read in Prague, the zone events are saved in, not the device's: saving an event unchanged
// from a device in another zone must not move it (final review I-2).
const PRAGUE = new Intl.DateTimeFormat('en-GB', {
  timeZone: EVENT_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
/** A moment as Kompas's event time, "YYYY-MM-DD HH:mm" in Prague. */
export function pragueTime(date: Date): string {
  const part = Object.fromEntries(PRAGUE.formatToParts(date).map((x) => [x.type, x.value]));
  return `${part.year}-${part.month}-${part.day} ${part.hour}:${part.minute}`;
}
const local = (iso: string) => pragueTime(new Date(iso));

export function fromGoogle(g: GoogleEvent, color?: string): CalEvent {
  const allDay = !g.start.dateTime;
  const e: CalEvent = {
    id: g.id,
    calendarId: g.calendarId,
    title: g.summary?.trim() || '(No title)',
    start: allDay ? g.start.date! : local(g.start.dateTime!),
    end: allDay ? addDays(g.end.date ?? g.start.date!, -1) : local(g.end.dateTime ?? g.start.dateTime!),
    allDay,
  };
  if (allDay && e.end < e.start) e.end = e.start;
  if (g.location) e.location = g.location;
  if (g.description) e.description = g.description;
  if (g.recurringEventId) e.recurringEventId = g.recurringEventId;
  if (color) e.color = color;
  return e;
}

const googleTime = (when: string): GoogleTime => ({ dateTime: `${when.slice(0, 10)}T${when.slice(11, 16)}:00`, timeZone: EVENT_ZONE });

export function toGoogle(e: Pick<CalEvent, 'title' | 'start' | 'end' | 'allDay' | 'location' | 'description'>): GoogleEventInput {
  const out: GoogleEventInput = e.allDay
    ? { summary: e.title, start: { date: e.start.slice(0, 10) }, end: { date: addDays(e.end.slice(0, 10), 1) } }
    : { summary: e.title, start: googleTime(e.start), end: googleTime(e.end) };
  if (e.location !== undefined) out.location = e.location;
  if (e.description !== undefined) out.description = e.description;
  return out;
}

/** Every day the event touches; a timed event ending at 00:00 does not touch that day. */
export function eventDays(e: CalEvent): string[] {
  const first = e.start.slice(0, 10);
  let last = e.end.slice(0, 10);
  if (!e.allDay && last > first && e.end.slice(11, 16) === '00:00') last = addDays(last, -1);
  const out: string[] = [];
  for (let d = first; d <= last && out.length < 400; d = addDays(d, 1)) out.push(d);
  return out;
}

/** The calendar new events go to: the chosen one, else the primary, else the first ('' with none). */
export const newEventCalendarOf = (calendars: readonly { id: string; primary: boolean }[], chosen: string): string =>
  calendars.find((c) => c.id === chosen)?.id ?? calendars.find((c) => c.primary)?.id ?? calendars[0]?.id ?? '';
