// iCal calendars (spec 2026-12-10): the events of an iCal file for some days, as Kompas shows them. ical.js
// reads the file, its time zones and its repeats; times come out in Prague like Google's (event.ts), and a
// time with no zone ("floating") is taken as a Prague time.
import ICAL from 'ical.js';
import { addDays } from '../days/dates';
import { pragueTime, type CalEvent } from './event';

// Enough for a daily event that started decades ago; ends a broken rule that never moves forward.
const MAX_STEPS = 50_000;

const read = (text: string): ICAL.Component | null => {
  try {
    const comp = new ICAL.Component(ICAL.parse(text));
    return comp.name === 'vcalendar' ? comp : null;
  } catch {
    return null;
  }
};

/** The calendar in a file. One line ical.js can't read makes it refuse the whole file: then the events are
 *  tried one by one and those that don't read are left out. */
function parse(text: string): ICAL.Component | null {
  return (
    read(text) ??
    read(
      text.replace(/^BEGIN:VEVENT\r?\n[\s\S]*?^END:VEVENT\r?\n?/gm, (event) =>
        read(`BEGIN:VCALENDAR\r\n${event.trimEnd()}\r\nEND:VCALENDAR`) ? event : '',
      ),
    )
  );
}

/** The calendar's own name (X-WR-CALNAME), or null. */
export function icalName(text: string): string | null {
  const name = parse(text)?.getFirstPropertyValue('x-wr-calname');
  return typeof name === 'string' && name.trim() ? name.trim() : null;
}

const pad = (n: number) => String(n).padStart(2, '0');
const dateOf = (t: ICAL.Time) => `${t.year}-${pad(t.month)}-${pad(t.day)}`;
const isFloating = (t: ICAL.Time) => !t.zone || t.zone === ICAL.Timezone.localTimezone || t.zone.tzid === 'floating';

// A TZID the file names but does not define (many generated feeds): its wall time is read in that zone
// with Intl, when Intl knows the name (final review #2). Unknown names stay floating (Prague).
const zoneFormats = new Map<string, Intl.DateTimeFormat | null>();
function zoneFormat(tzid: string): Intl.DateTimeFormat | null {
  if (!zoneFormats.has(tzid)) {
    try {
      const opts = { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' } as const;
      zoneFormats.set(tzid, new Intl.DateTimeFormat('en-GB', { ...opts, timeZone: tzid, hourCycle: 'h23' }));
    } catch {
      zoneFormats.set(tzid, null);
    }
  }
  return zoneFormats.get(tzid)!;
}
function zoneOffsetMs(f: Intl.DateTimeFormat, ms: number): number {
  const p = Object.fromEntries(f.formatToParts(new Date(ms)).map((x) => [x.type, Number(x.value)]));
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - ms;
}
function wallTimeIn(t: ICAL.Time, tzid: string): Date | null {
  const f = zoneFormat(tzid);
  if (!f) return null;
  const wall = Date.UTC(t.year, t.month - 1, t.day, t.hour, t.minute, t.second);
  const first = wall - zoneOffsetMs(f, wall);
  return new Date(wall - zoneOffsetMs(f, first));
}

/** The moment a time stands for (floating times as UTC wall time, close enough for range checks). */
function momentOf(t: ICAL.Time, tzid?: string): number {
  if (!isFloating(t)) return t.toJSDate().getTime();
  return (tzid && wallTimeIn(t, tzid)?.getTime()) || Date.UTC(t.year, t.month - 1, t.day, t.hour, t.minute);
}
function timeOf(t: ICAL.Time, tzid?: string): string {
  if (!isFloating(t)) return pragueTime(t.toJSDate());
  const there = tzid ? wallTimeIn(t, tzid) : null;
  return there ? pragueTime(there) : `${dateOf(t)} ${pad(t.hour)}:${pad(t.minute)}`;
}
const tzidOf = (e: ICAL.Event, prop: 'dtstart' | 'dtend'): string | undefined => {
  const v = (e.component.getFirstProperty(prop) ?? e.component.getFirstProperty('dtstart'))?.getParameter('tzid');
  return typeof v === 'string' ? v : undefined;
};
const cancelled = (e: ICAL.Event) => String(e.component.getFirstPropertyValue('status') ?? '').toUpperCase() === 'CANCELLED';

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
  const s = allDay ? dateOf(start) : timeOf(start, tzidOf(item, 'dtstart'));
  let e = end ? (allDay ? addDays(dateOf(end), -1) : timeOf(end, tzidOf(item, 'dtend'))) : s;
  if (e < s) e = s;
  const inRange = allDay ? s < to && e >= from : s < to && (e > `${from} 00:00` || (e === s && s >= from));
  if (!inRange) return null;
  const out: CalEvent = { id, calendarId, color, title: item.summary?.trim() || '(No title)', start: s, end: e, allDay, readOnly: true };
  if (item.location) out.location = item.location;
  if (item.description) out.description = item.description;
  return out;
}

/** A stable id for an event without a UID: a short hash of its start, title and place in the file. */
function fallbackUid(v: ICAL.Component, index: number): string {
  const text = `${v.getFirstPropertyValue('dtstart') ?? ''}|${v.getFirstPropertyValue('summary') ?? ''}|${index}`;
  let h = 0x811c9dc5; // FNV-1a
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return `nouid-${(h >>> 0).toString(36)}`;
}

// A file read once serves every month asked of it (final review #3): its events, keyed, ready to expand.
// The key is the event's UID (or a fallback for an event without one, so each still shows).
const parsed = new Map<string, [string, ICAL.Event][]>();
function eventsOf(text: string): [string, ICAL.Event][] | null {
  const kept = parsed.get(text);
  if (kept) return kept;
  const comp = parse(text);
  if (!comp) return null;
  const masters = new Map<string, ICAL.Event>();
  const exceptions: ICAL.Event[] = [];
  // One event that does not read is left out; the others stay.
  const each = <T>(list: T[], fn: (x: T, i: number) => void) =>
    list.forEach((x, i) => {
      try {
        fn(x, i);
      } catch {}
    });
  each(comp.getAllSubcomponents('vtimezone'), (tz) => ICAL.TimezoneService.register(tz));
  each(comp.getAllSubcomponents('vevent'), (v, index) => {
    // strictExceptions + no exceptions: ical.js would otherwise scan the whole file for every event and
    // attach any moved occurrence to any series (final review #1). They are paired by UID below.
    const e = new ICAL.Event(v, { strictExceptions: true, exceptions: [] });
    if (!e.uid) masters.set(fallbackUid(v, index), e);
    else if (v.hasProperty('recurrence-id')) exceptions.push(e);
    else masters.set(e.uid, e);
  });
  each(exceptions, (x) => {
    const master = masters.get(x.uid);
    if (master) master.relateException(x);
    else masters.set(`${x.uid}~${x.recurrenceId}`, x); // a moved occurrence without its series: shown on its own
  });
  const list = [...masters];
  parsed.set(text, list);
  if (parsed.size > 8) parsed.delete(parsed.keys().next().value!);
  return list;
}

const DAY_MS = 86_400_000;

/** Every occurrence touching the days [from, to) ('YYYY-MM-DD'); [] for a file that does not read. */
export function icalEvents(text: string, calendarId: string, color: string, from: string, to: string): CalEvent[] {
  let masters: [string, ICAL.Event][] | null;
  try {
    masters = eventsOf(text);
  } catch {
    return [];
  }
  if (!masters) return [];
  // Cheap bounds with two days' margin for zones; the exact check is toEvent's.
  const lo = Date.parse(`${from}T00:00:00Z`) - 2 * DAY_MS;
  const hi = Date.parse(`${to}T00:00:00Z`) + 2 * DAY_MS;
  const out: CalEvent[] = [];
  for (const [key, e] of masters) {
    try {
      if (!e.startDate || cancelled(e)) continue;
      if (!e.isRecurring()) {
        const tz = tzidOf(e, 'dtstart');
        if (momentOf(e.startDate, tz) >= hi || momentOf(e.endDate ?? e.startDate, tzidOf(e, 'dtend')) < lo) continue;
        const one = toEvent(e, e.startDate, e.endDate, e.uid || key, calendarId, color, from, to);
        if (one) out.push(one);
        continue;
      }
      const tz = tzidOf(e, 'dtstart');
      const uid = e.uid || key;
      const far = (at: number) => at >= hi || at < lo - 31 * DAY_MS;
      const occurrence = (slot: ICAL.Time) => {
        const d = e.getOccurrenceDetails(slot);
        if (cancelled(d.item)) return;
        const start = d.startDate;
        const begins = start.isDate ? dateOf(start) : timeOf(start, tzidOf(d.item, 'dtstart'));
        const one = toEvent(d.item, start, d.endDate, `${uid}~${begins}`, calendarId, color, from, to);
        if (one) out.push(one);
      };
      const it = e.iterator();
      for (let step = 0, next = it.next(); next && step < MAX_STEPS; step++, next = it.next()) {
        const at = momentOf(next, tz);
        if (at >= hi) break; // past the range: a moved one from there is read below
        if (at < lo - 31 * DAY_MS) continue; // far before: likewise
        occurrence(next);
      }
      // Moved occurrences whose own slot is far from the range: toEvent keeps those moved into it.
      for (const x of Object.values(e.exceptions)) if (x.recurrenceId && far(momentOf(x.recurrenceId, tz))) occurrence(x.recurrenceId);
    } catch {} // a broken event is left out; what was read of it still shows
  }
  return out.sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0));
}
