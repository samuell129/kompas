// Review periods (spec 8.16): ISO weeks (2026-W50), months (2026-12), quarters (2026-Q4) and years
// (2026). A period's key is its review file's name. Weeks follow ISO 8601: Monday first, and a week
// belongs to the year of its Thursday, so 31 Dec 2026 and 1 Jan 2027 are both 2026-W53.
import { addDays, dayKey, isoWeek, parseKey } from '../days/dates';

export type PeriodKind = 'week' | 'month' | 'quarter' | 'year';

export interface Period {
  kind: PeriodKind;
  key: string;
  label: string;
  /** Every day from start to end, inclusive. */
  days: string[];
  start: string;
  end: string;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const p2 = (n: number) => String(n).padStart(2, '0');

function span(start: string, end: string): string[] {
  const days: string[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) days.push(d);
  return days;
}

/** The year a day's ISO week belongs to: the year of that week's Thursday. */
function weekYear(day: string): number {
  const weekday = parseKey(day).getDay() || 7;
  return parseKey(addDays(day, 4 - weekday)).getFullYear();
}

/** Monday of ISO week `w` of `year`. Week 1 holds 4 January. */
function mondayOf(year: number, w: number): string {
  const jan4 = dayKey(new Date(year, 0, 4));
  const weekday = parseKey(jan4).getDay() || 7;
  return addDays(jan4, 1 - weekday + (w - 1) * 7);
}

const weeksInYear = (year: number) => isoWeek(parseKey(addDays(mondayOf(year + 1, 1), -1)));

function short(day: string, withMonth: boolean, withYear: boolean): string {
  const d = parseKey(day);
  let s = String(d.getDate());
  if (withMonth) s += ` ${MONTHS[d.getMonth()].slice(0, 3)}`;
  if (withYear) s += ` ${d.getFullYear()}`;
  return s;
}

function week(year: number, w: number): Period {
  const start = mondayOf(year, w);
  const end = addDays(start, 6);
  const sameYear = start.slice(0, 4) === end.slice(0, 4);
  const sameMonth = sameYear && start.slice(5, 7) === end.slice(5, 7);
  const range = sameMonth
    ? `${short(start, false, false)}–${short(end, true, true)}`
    : `${short(start, true, !sameYear)} – ${short(end, true, true)}`;
  return { kind: 'week', key: `${year}-W${p2(w)}`, label: `Week ${w} · ${range}`, days: span(start, end), start, end };
}

function month(year: number, m0: number): Period {
  const start = dayKey(new Date(year, m0, 1));
  const end = dayKey(new Date(year, m0 + 1, 0));
  return { kind: 'month', key: `${year}-${p2(m0 + 1)}`, label: `${MONTHS[m0]} ${year}`, days: span(start, end), start, end };
}

function quarter(year: number, q: number): Period {
  const start = dayKey(new Date(year, (q - 1) * 3, 1));
  const end = dayKey(new Date(year, q * 3, 0));
  return { kind: 'quarter', key: `${year}-Q${q}`, label: `Q${q} ${year}`, days: span(start, end), start, end };
}

function year(y: number): Period {
  const start = `${y}-01-01`;
  const end = `${y}-12-31`;
  return { kind: 'year', key: String(y), label: String(y), days: span(start, end), start, end };
}

export function parsePeriod(key: string): Period | null {
  let m = /^(\d{4})-W(\d{2})$/.exec(key);
  if (m) {
    const [y, w] = [Number(m[1]), Number(m[2])];
    return w >= 1 && w <= weeksInYear(y) ? week(y, w) : null;
  }
  if ((m = /^(\d{4})-(\d{2})$/.exec(key))) {
    const mo = Number(m[2]);
    return mo >= 1 && mo <= 12 ? month(Number(m[1]), mo - 1) : null;
  }
  if ((m = /^(\d{4})-Q([1-4])$/.exec(key))) return quarter(Number(m[1]), Number(m[2]));
  if (/^\d{4}$/.test(key)) return year(Number(key));
  return null;
}

export function periodOf(kind: PeriodKind, day: string): Period {
  const d = parseKey(day);
  if (kind === 'week') return week(weekYear(day), isoWeek(d));
  if (kind === 'month') return month(d.getFullYear(), d.getMonth());
  if (kind === 'quarter') return quarter(d.getFullYear(), Math.floor(d.getMonth() / 3) + 1);
  return year(d.getFullYear());
}

/** The period `n` steps later (negative goes back), of the same kind. */
export function shiftPeriod(p: Period, n: number): Period {
  if (p.kind === 'week') return periodOf('week', addDays(p.start, 7 * n));
  const d = parseKey(p.start);
  const months = p.kind === 'month' ? 1 : p.kind === 'quarter' ? 3 : 12;
  return periodOf(p.kind, dayKey(new Date(d.getFullYear(), d.getMonth() + months * n, 1)));
}

/** The ISO weeks that overlap p, in order. */
export function weeksOf(p: Period): Period[] {
  const out: Period[] = [];
  for (let w = periodOf('week', p.start); w.start <= p.end; w = shiftPeriod(w, 1)) out.push(w);
  return out;
}

/** The months inside p (a quarter or a year), in order. */
export function monthsOf(p: Period): Period[] {
  const out: Period[] = [];
  for (let m = periodOf('month', p.start); m.start <= p.end; m = shiftPeriod(m, 1)) out.push(m);
  return out;
}
