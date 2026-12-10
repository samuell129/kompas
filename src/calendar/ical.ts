// iCal calendars (spec 2026-12-10): the events of an iCal file for some days, as Kompas shows them. ical.js
// reads the file, its time zones and its repeats; times come out in Prague like Google's (event.ts), and a
// time with no zone ("floating") is taken as a Prague time.
import ICAL from 'ical.js';
import { addDays } from '../days/dates';
import { pragueTime, type CalEvent } from './event';

// Enough for a daily event that started decades ago; ends a broken rule that never moves forward.
const MAX_STEPS = 50_000;

function parse(text: string): ICAL.Component | null {
  try {
    const comp = new ICAL.Component(ICAL.parse(text));
    return comp.name === 'vcalendar' ? comp : null;
  } catch {
    return null;
  }
}

/** The calendar's own name (X-WR-CALNAME), or null. */
export function icalName(text: string): string | null {
  const name = parse(text)?.getFirstPropertyValue('x-wr-calname');
  return typeof name === 'string' && name.trim() ? name.trim() : null;
}

const pad = (n: number) => String(n).padStart(2, '0');
const dateOf = (t: ICAL.Time) => `${t.year}-${pad(t.month)}-${pad(t.day)}`;
const isFloating = (t: ICAL.Time) => !t.zone || t.zone === ICAL.Timezone.localTimezone || t.zone.tzid === 'floating';
const timeOf = (t: ICAL.Time) => (isFloating(t) ? `${dateOf(t)} ${pad(t.hour)}:${pad(t.minute)}` : pragueTime(t.toJSDate()));

/** One occurrence as a CalEvent, or null when it does not touch the days [from, to). */
function toEvent(
  item: ICAL.Event,
  start: ICAL.Time,
  end: ICAL.Time | null,
  id: string,
  calendarId: string,
  color: string,
  from: string,
  to: string,
) {
  const allDay = start.isDate;
  const s = allDay ? dateOf(start) : timeOf(start);
  let e = end ? (allDay ? addDays(dateOf(end), -1) : timeOf(end)) : s;
  if (e < s) e = s;
  const inRange = allDay ? s < to && e >= from : s < to && (e > `${from} 00:00` || (e === s && s >= from));
  if (!inRange) return null;
  const out: CalEvent = { id, calendarId, color, title: item.summary?.trim() || '(No title)', start: s, end: e, allDay, readOnly: true };
  if (item.location) out.location = item.location;
  if (item.description) out.description = item.description;
  return out;
}

/** Every occurrence touching the days [from, to) ('YYYY-MM-DD'); [] for a file that does not read. */
export function icalEvents(text: string, calendarId: string, color: string, from: string, to: string): CalEvent[] {
  const comp = parse(text);
  if (!comp) return [];
  const out: CalEvent[] = [];
  try {
    for (const tz of comp.getAllSubcomponents('vtimezone')) ICAL.TimezoneService.register(tz);

    const masters = new Map<string, ICAL.Event>();
    const exceptions: ICAL.Event[] = [];
    for (const v of comp.getAllSubcomponents('vevent')) {
      const e = new ICAL.Event(v);
      if (v.hasProperty('recurrence-id')) exceptions.push(e);
      else masters.set(e.uid, e);
    }
    for (const x of exceptions) {
      const master = masters.get(x.uid);
      if (master) master.relateException(x);
      else masters.set(`${x.uid}~${x.recurrenceId}`, x); // a moved occurrence without its series: shown on its own
    }

    for (const [key, e] of masters) {
      if (!e.startDate) continue;
      if (!e.isRecurring()) {
        const one = toEvent(e, e.startDate, e.endDate, e.uid || key, calendarId, color, from, to);
        if (one) out.push(one);
        continue;
      }
      const it = e.iterator();
      for (let step = 0, next = it.next(); next && step < MAX_STEPS; step++, next = it.next()) {
        const d = e.getOccurrenceDetails(next);
        const start = d.startDate;
        const begins = start.isDate ? dateOf(start) : timeOf(start);
        const series = next.isDate ? dateOf(next) : timeOf(next);
        if (begins >= to && series >= to) break; // past the range (a moved one can only come from before)
        const one = toEvent(d.item, start, d.endDate, `${e.uid}~${begins}`, calendarId, color, from, to);
        if (one) out.push(one);
      }
    }
  } catch {
    return out; // a broken event ends the reading; what was read still shows
  }
  return out.sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0));
}
