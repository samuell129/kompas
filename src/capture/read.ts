// Smart capture (Phase 4, option C, docs/mockups/smart-capture.png): what a captured line says about
// itself. Reads a day ("zítra", "pátek", "21.12."), a time or range ("10:00", "14.30", "v 10", "10-11"),
// an area (#work, #rodina) and a priority (!high, !!) from the first line, in Czech and English, accents
// optional; the words it read come out of the title. A time makes an event, a day, area or priority
// alone a task, nothing an idea. Everything runs on the device; nothing is sent anywhere to read it.
import { addDays, dayKey, isRealDate } from '../days/dates';
import { CALENDAR_AREAS, type CalendarAreaId } from '../settings/sharedSettings';
import type { Priority } from '../tasks/task';

export type CaptureKind = 'event' | 'task' | 'idea';

export interface CaptureReading {
  /** The first line without the words that were read. */
  title: string;
  /** The lines after the first. */
  body: string;
  kind: CaptureKind;
  /** YYYY-MM-DD. */
  day?: string;
  /** HH:mm. */
  start?: string;
  /** HH:mm, only when the text gave one (an event without it lasts an hour). */
  end?: string;
  /** An event's area; a task never gets Family (only calendars have it), so it gets Personal. */
  area?: CalendarAreaId;
  priority?: Priority;
}

type Span = { from: number; to: number };

const p2 = (n: number) => String(n).padStart(2, '0');
// Letters and digits: a token never starts or ends inside a word.
const B = '(?<![\\p{L}\\d])';
const E = '(?![\\p{L}\\d])';

/** Lower case without accents, one character for one, so positions match the original text. */
function foldKeepingLength(s: string): string {
  const f = [...s].map((c) => c.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase() || c).join('');
  return f.length === s.length ? f : s.toLowerCase();
}

const AREA_WORDS: Record<string, CalendarAreaId> = {
  personal: 'personal',
  osobni: 'personal',
  work: 'work',
  prace: 'work',
  family: 'family',
  rodina: 'family',
};
const PRIORITY_WORDS: Record<string, Priority> = {
  '!': 'high',
  '!!': 'high',
  '!high': 'high',
  '!vysoka': 'high',
  '!low': 'low',
  '!nizka': 'low',
};
const RELATIVE: Record<string, number> = { dnes: 0, today: 0, zitra: 1, tomorrow: 1, pozitri: 2 };
// Sunday = 0, as Date.getDay().
const WEEKDAYS: Record<string, number> = {
  nedele: 0, nedeli: 0, sunday: 0,
  pondeli: 1, monday: 1,
  utery: 2, tuesday: 2,
  streda: 3, stredu: 3, wednesday: 3,
  ctvrtek: 4, thursday: 4,
  patek: 5, friday: 5,
  sobota: 6, sobotu: 6, saturday: 6,
}; // prettier-ignore
// Short names are ordinary words too ("po obědě", "we sat"): read only next to a time.
const SHORT_WEEKDAYS: Record<string, number> = {
  ne: 0,
  sun: 0,
  po: 1,
  mon: 1,
  ut: 2,
  tue: 2,
  st: 3,
  wed: 3,
  ct: 4,
  thu: 4,
  pa: 5,
  fri: 5,
  so: 6,
  sat: 6,
};
// Whole names and their usual short forms only: "Martin 10" and "10 nových" are not dates.
const MONTHS = [
  'jan(?:uary)?', 'feb(?:ruary)?', 'mar(?:ch)?', 'apr(?:il)?', 'may', 'june?', 'july?', 'aug(?:ust)?',
  'sep(?:t(?:ember)?)?', 'oct(?:ober)?', 'nov(?:ember)?', 'dec(?:ember)?',
]; // prettier-ignore
const monthOf = (word: string) => MONTHS.findIndex((m) => new RegExp(`^${m}$`).test(word)) + 1;
// Small words before a day or time that go with it: "v pátek", "ve 3", "at 3pm", "on monday".
const LEAD_WORDS = new Set(['v', 've', 'at', 'on', 'od', 'from']);

const T = '(\\d{1,2})(?:[:.](\\d{2}))?';

function hhmm(h: string, m: string | undefined, ampm?: string): string | null {
  let hour = Number(h);
  const min = m ? Number(m) : 0;
  if (ampm) {
    if (hour < 1 || hour > 12) return null;
    hour = (hour % 12) + (ampm === 'pm' ? 12 : 0);
  }
  return hour <= 23 && min <= 59 ? `${p2(hour)}:${p2(min)}` : null;
}

export function readCapture(text: string, now: Date): CaptureReading {
  const [first = '', ...rest] = text.split('\n');
  const line = first;
  const body = rest.join('\n').trim();
  const idea: CaptureReading = { title: line.trim(), body, kind: 'idea' };
  if (/https?:\/\/|www\./i.test(line)) return idea;

  const f = foldKeepingLength(line);
  const taken: Span[] = [];
  const free = (from: number, to: number) => taken.every((s) => to <= s.from || from >= s.to);
  const take = (from: number, to: number) => taken.push({ from, to });
  const each = (re: RegExp, fn: (m: RegExpExecArray) => boolean | void) => {
    for (const m of f.matchAll(new RegExp(re.source, 'gu'))) {
      if (free(m.index!, m.index! + m[0].length) && fn(m as RegExpExecArray) !== false) take(m.index!, m.index! + m[0].length);
    }
  };

  let area: CalendarAreaId | undefined;
  let priority: Priority | undefined;
  let day: string | undefined;
  let start: string | undefined;
  let end: string | undefined;
  const today = dayKey(now);
  const year = now.getFullYear();

  each(/(?<!\S)#([a-z]+)(?!\S)/, (m) => {
    const a = AREA_WORDS[m[1]];
    if (!a || area) return false;
    area = a;
  });
  each(/(?<!\S)(!!|![a-z]*)(?!\S)/, (m) => {
    const p = PRIORITY_WORDS[m[1]];
    if (!p || priority) return false;
    priority = p;
  });

  // Dates before times, so "21.12." is never read as 21:12.
  const setDay = (key: string | null) => {
    if (!key || day || !isRealDate(key)) return false;
    day = key;
  };
  const nextYearIfPast = (m: number, d: number, y?: string) => {
    const key = `${y ?? year}-${p2(m)}-${p2(d)}`;
    return !y && key < today ? `${year + 1}-${p2(m)}-${p2(d)}` : key;
  };
  each(new RegExp(`${B}(\\d{4})-(\\d{2})-(\\d{2})${E}`), (m) => setDay(`${m[1]}-${m[2]}-${m[3]}`));
  each(new RegExp(`${B}(\\d{1,2})\\.\\s?(\\d{1,2})\\.(\\d{4})?(?![\\p{L}\\d.])`), (m) =>
    setDay(nextYearIfPast(Number(m[2]), Number(m[1]), m[3])),
  );
  const month = `(${MONTHS.join('|')})`;
  each(new RegExp(`${B}(\\d{1,2})\\.?\\s${month}${E}`), (m) => setDay(nextYearIfPast(monthOf(m[2]), Number(m[1]))));
  each(new RegExp(`${B}${month}\\s(\\d{1,2})${E}`), (m) => setDay(nextYearIfPast(monthOf(m[1]), Number(m[2]))));

  // A number with a currency beside it is a price.
  const isPrice = (m: RegExpExecArray) =>
    /^\s?(?:kc|czk|eur|usd|gbp|korun\w*|[€$£]|,-)(?![a-z])/.test(f.slice(m.index + m[0].length)) || /[€$£]\s?$/.test(f.slice(0, m.index));
  // "9.20" may be a price too: a time at the start of the line, or right after a day or a small word ("v 9.20").
  const afterDay = (at: number) => {
    const before = f.slice(0, at).trimEnd();
    const word = /[a-z]+$/.exec(before)?.[0] ?? '';
    return (
      !before ||
      LEAD_WORDS.has(word) ||
      word in RELATIVE ||
      word in WEEKDAYS ||
      word in SHORT_WEEKDAYS ||
      taken.some((s) => s.to === before.length)
    );
  };

  // Times: a range, then one time.
  each(new RegExp(`${B}${T}\\s?[-–]\\s?${T}${E}`), (m) => {
    const a = hhmm(m[1], m[2]);
    const b = hhmm(m[3], m[4]);
    if (!a || !b || start || isPrice(m)) return false;
    start = a;
    end = b;
  });
  const setStart = (t: string | null) => {
    if (!t || start) return false;
    start = t;
  };
  each(new RegExp(`${B}(\\d{1,2}):(\\d{2})${E}`), (m) => setStart(hhmm(m[1], m[2])));
  each(new RegExp(`${B}(\\d{1,2})\\.(\\d{2})(?![\\p{L}\\d.])`), (m) =>
    isPrice(m) || (m[1].length === 1 && !afterDay(m.index)) ? false : setStart(hhmm(m[1], m[2])),
  );
  each(new RegExp(`${B}(\\d{1,2})(?::(\\d{2}))?\\s?(am|pm)${E}`), (m) => setStart(hhmm(m[1], m[2], m[3])));
  each(new RegExp(`${B}(\\d{1,2})h${E}`), (m) => setStart(hhmm(m[1], undefined)));
  each(new RegExp(`${B}(?:v|ve|at)\\s(\\d{1,2})(?![\\p{L}\\d:.])`), (m) => setStart(hhmm(m[1], undefined)));
  const timeSpans = [...taken];

  const weekday = (dow: number) => addDays(today, (dow - now.getDay() + 7) % 7 || 7);
  each(new RegExp(`${B}([a-z]+)${E}`), (m) => {
    const w = m[1];
    if (w in RELATIVE) return setDay(addDays(today, RELATIVE[w]));
    if (w in WEEKDAYS) return setDay(weekday(WEEKDAYS[w]));
    if (w in SHORT_WEEKDAYS) {
      const from = m.index!;
      const to = from + w.length;
      const nextToTime = timeSpans.some((s) => /^\s+$/.test(f.slice(to, s.from)) || /^\s+$/.test(f.slice(s.to, from)));
      return nextToTime ? setDay(weekday(SHORT_WEEKDAYS[w])) : false;
    }
    return false;
  });

  if (!day && !start && !area && !priority) return idea;

  // A small word right before a day or time goes with it.
  for (const s of [...taken]) {
    const before = /([\p{L}]+)\s+$/u.exec(f.slice(0, s.from));
    if (before && LEAD_WORDS.has(before[1]) && free(before.index, before.index + before[1].length)) {
      take(before.index, before.index + before[1].length);
    }
  }
  const chars = [...line].map((c, i) => (taken.some((s) => i >= s.from && i < s.to) ? ' ' : c));
  const title = chars
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[,;:–-]+\s*|\s*[,;:–-]+$/g, '');

  if (start && !day) day = start > `${p2(now.getHours())}:${p2(now.getMinutes())}` ? today : addDays(today, 1);
  const kind: CaptureKind = start ? 'event' : 'task';
  const out: CaptureReading = { title, body, kind };
  if (day) out.day = day;
  if (start) out.start = start;
  if (end) out.end = end;
  if (area) out.area = kind === 'task' && area === 'family' ? 'personal' : area;
  if (priority) out.priority = priority;
  return out;
}

const DAY = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
/** "Sat 19 Dec". */
export const shortDay = (key: string) =>
  DAY.format(new Date(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1, Number(key.slice(8, 10))));

/** What was read, for the Make button and the Inbox: "Sat 19 Dec, 10:00, Family". */
export function readingLabel(r: CaptureReading): string {
  const parts: string[] = [];
  if (r.day) parts.push(shortDay(r.day));
  if (r.start) parts.push(r.end ? `${r.start}–${r.end}` : r.start);
  if (r.priority && r.priority !== 'normal') parts.push(r.priority === 'high' ? 'High priority' : 'Low priority');
  if (r.area) parts.push(CALENDAR_AREAS.find((a) => a.id === r.area)?.name ?? r.area);
  return parts.join(', ');
}

const DEFAULT_EVENT_MINUTES = 60;

/** The Google event a reading becomes (only for kind 'event'): an hour without an end. */
export function captureEvent(r: CaptureReading): { title: string; start: string; end: string; allDay: false; description?: string } {
  const day = r.day!;
  const start = r.start!;
  const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  let endMins = r.end ? mins(r.end) : mins(start) + DEFAULT_EVENT_MINUTES;
  if (endMins <= mins(start)) endMins += 1440;
  const endDay = addDays(day, Math.floor(endMins / 1440));
  const rest = endMins % 1440;
  const ev: { title: string; start: string; end: string; allDay: false; description?: string } = {
    title: r.title,
    start: `${day} ${start}`,
    end: `${endDay} ${p2(Math.floor(rest / 60))}:${p2(rest % 60)}`,
    allDay: false,
  };
  if (r.body) ev.description = r.body;
  return ev;
}

/** Where an event of this area goes: the first shown Google calendar of the area, else `fallback`. */
export function calendarForArea(
  calendars: readonly { id: string; show: boolean; area?: CalendarAreaId }[],
  area: CalendarAreaId | undefined,
  fallback: string,
): string {
  return (area && calendars.find((c) => c.show && c.area === area)?.id) || fallback;
}

/** A task's fields from a reading; an event reading made as a task keeps its time in `planned`. */
export function captureTask(r: CaptureReading): Record<string, string> {
  const f: Record<string, string> = { title: r.title, status: 'open', priority: r.priority ?? 'normal' };
  if (r.area) f.area = r.area === 'family' ? 'personal' : r.area;
  if (r.day) f.planned = r.start ? `${r.day} ${r.start}` : r.day;
  return f;
}
