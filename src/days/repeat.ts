// Repeating (stage 13): the rule a task or a planned expense repeats by, and the dates it gives.
//
// Stored as one short text, so two devices can't mix halves of two rules:
//   "1 day", "14 day"      every day, every 14 days
//   "1 week 1,4"           every week on Monday and Thursday (1 = Monday … 7 = Sunday)
//   "1 month 31"           every month on the 31st, or its last day when it is shorter
//   "1 year 29"            every year in the date's own month
import { addDays, dayKey, isRealDate, parseKey, weekDays } from './dates';

export type RepeatUnit = 'day' | 'week' | 'month' | 'year';

export interface Repeat {
  every: number;
  unit: RepeatUnit;
  /** Weeks: the weekdays, 1 (Monday) to 7. */
  days?: number[];
  /** Months and years: the day it was set for, kept through shorter months. */
  dayOfMonth?: number;
}

export const REPEAT_MAX = 999;

export function parseRepeat(v: unknown): Repeat | undefined {
  const m = typeof v === 'string' ? /^([1-9]\d{0,2}) (day|week|month|year)(?: ([\d,]+))?$/.exec(v) : null;
  if (!m) return undefined;
  const every = Number(m[1]);
  const unit = m[2] as RepeatUnit;
  const extra = m[3]?.split(',').map(Number) ?? [];
  if (unit === 'week') {
    if (extra.some((d) => !(d >= 1 && d <= 7))) return undefined;
    return { every, unit, days: extra.length ? [...new Set(extra)].sort((a, b) => a - b) : undefined };
  }
  if (unit === 'day') return { every, unit };
  const day = extra[0];
  return { every, unit, dayOfMonth: day >= 1 && day <= 31 ? day : undefined };
}

export function formatRepeat(r: Repeat): string {
  const extra = r.unit === 'week' ? r.days?.join(',') : r.unit === 'day' ? undefined : r.dayOfMonth;
  return `${r.every} ${r.unit}${extra ? ` ${extra}` : ''}`;
}

const weekday = (key: string) => parseKey(key).getDay() || 7;
const dayOf = (key: string) => Number(key.slice(8, 10));

/** A rule for this unit that fits the date: its weekday, or its day of the month. */
export function repeatFor(unit: RepeatUnit, every: number, date: string): Repeat {
  if (unit === 'week') return { every, unit, days: [weekday(date)] };
  if (unit === 'day') return { every, unit };
  return { every, unit, dayOfMonth: dayOf(date) };
}

const lastDay = (year: number, month0: number) => new Date(year, month0 + 1, 0).getDate();

/** The day of the month to aim for: the rule's own, unless the date was moved off it by hand. */
function aim(r: Repeat, date: string): number {
  const d = parseKey(date);
  const own = r.dayOfMonth;
  return own && Math.min(own, lastDay(d.getFullYear(), d.getMonth())) === d.getDate() ? own : d.getDate();
}

function step(r: Repeat, from: string): string {
  if (r.unit === 'day') return addDays(from, r.every);
  if (r.unit === 'week') {
    if (!r.days?.length) return addDays(from, 7 * r.every);
    const later = r.days.find((d) => d > weekday(from));
    const monday = weekDays(from)[0];
    return later ? addDays(monday, later - 1) : addDays(monday, 7 * r.every + r.days[0] - 1);
  }
  const d = parseKey(from);
  const months = r.unit === 'year' ? 12 * r.every : r.every;
  const first = new Date(d.getFullYear(), d.getMonth() + months, 1);
  const day = Math.min(aim(r, from), lastDay(first.getFullYear(), first.getMonth()));
  return dayKey(new Date(first.getFullYear(), first.getMonth(), day));
}

/**
 * The next date after `date`, and after today: missed ones are skipped, never piled up.
 * `fromDone` counts from today (the day it was done) instead of from the date it had.
 */
export function afterDate(r: Repeat, date: string, today: string, fromDone = false): string {
  if (fromDone) return step({ every: r.every, unit: r.unit }, today);
  if (!isRealDate(date)) date = today;
  // The day of the month survives the short months on the way.
  const rule = r.unit === 'month' || r.unit === 'year' ? { ...r, dayOfMonth: aim(r, date) } : r;
  let next = step(rule, date);
  while (next <= today) next = step(rule, next);
  return next;
}

/** Where a rule without a date starts: today, or the first of its weekdays from today on. */
export function firstDate(r: Repeat, today: string): string {
  if (r.unit !== 'week' || !r.days?.length || r.days.includes(weekday(today))) return today;
  return step({ ...r, every: 1 }, today);
}

const LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const ordinal = (n: number) => {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  return `${n}${teen ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`;
};

/** "Every Thursday", "Monthly, 21st", "14 days after done". */
export function repeatLabel(r: Repeat, date?: string, fromDone = false): string {
  const many = `${r.every} ${r.unit}${r.every === 1 ? '' : 's'}`;
  if (fromDone) return `${many} after done`;
  const every = r.every === 1 ? `Every ${r.unit}` : `Every ${many}`;
  if (r.unit === 'day') return every;
  if (r.unit === 'week') {
    if (!r.days?.length) return every;
    if (r.every === 1 && r.days.length === 1) return `Every ${LONG[r.days[0] - 1]}`;
    if (r.every === 1 && r.days.join() === '1,2,3,4,5') return 'Every weekday';
    if (r.every === 1 && r.days.length === 7) return 'Every day';
    const days = r.days.map((d) => LONG[d - 1].slice(0, 3)).join(', ');
    return r.every === 1 ? `Every ${days}` : `${every}, ${days}`;
  }
  const real = date && isRealDate(date) ? date : undefined;
  const day = real ? aim(r, real) : r.dayOfMonth;
  if (r.unit === 'month') return `${r.every === 1 ? 'Monthly' : every}${day ? `, ${ordinal(day)}` : ''}`;
  const month = real ? ` ${parseKey(real).toLocaleDateString('en-GB', { month: 'short' })}` : '';
  return `${r.every === 1 ? 'Yearly' : every}${day && month ? `, ${day}${month}` : ''}`;
}

/** What an amount paid by this rule comes to in a month. */
export function monthlyShare(r: Repeat, amount: number): number {
  const perYear = { day: 365.25, week: 365.25 / 7, month: 12, year: 1 }[r.unit] / r.every;
  return (amount * perYear) / 12;
}
