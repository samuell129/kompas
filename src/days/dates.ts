// Date helpers shared by the life screens. All dates are the device's local time.

const p2 = (n: number) => String(n).padStart(2, '0');

/** The day's key and file name: local YYYY-MM-DD. */
export const dayKey = (d: Date): string => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;

/** ISO 8601 week number: weeks start on Monday; week 1 holds the year's first Thursday. */
export function isoWeek(d: Date): number {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const weekday = t.getUTCDay() || 7; // Monday 1 … Sunday 7
  t.setUTCDate(t.getUTCDate() + 4 - weekday); // the Thursday of this week
  const yearStart = Date.UTC(t.getUTCFullYear(), 0, 1);
  return Math.ceil(((t.getTime() - yearStart) / 86400000 + 1) / 7);
}

/** obsidian_glass's greeting: night before 5, morning before 12, afternoon before 18, then evening. */
export function greeting(d: Date): string {
  const h = d.getHours();
  if (h < 5) return 'Good night';
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

/** A day key back to its date, at local midnight. */
export function parseKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** True only for a date that exists: "2026-02-30" and "2026-13-45" are refused. */
export function isRealDate(key: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(key) && dayKey(parseKey(key)) === key;
}

/** The day `n` days after `key` (negative goes back). Calendar days, so daylight saving can't skew it. */
export function addDays(key: string, n: number): string {
  const d = parseKey(key);
  return dayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n));
}

/** Monday … Sunday of the ISO week that holds `key`. */
export function weekDays(key: string): string[] {
  const weekday = parseKey(key).getDay() || 7; // Monday 1 … Sunday 7
  const monday = addDays(key, 1 - weekday);
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

/** A month as Monday-first rows with their ISO week numbers; days of the months around it fill the rows. */
export function monthGrid(year: number, month0: number): { week: number; days: string[] }[] {
  const first = dayKey(new Date(year, month0, 1));
  const last = dayKey(new Date(year, month0 + 1, 0));
  const rows: { week: number; days: string[] }[] = [];
  for (let start = weekDays(first)[0]; start <= last; start = addDays(start, 7)) {
    const days = weekDays(start);
    rows.push({ week: isoWeek(parseKey(days[0])), days });
  }
  return rows;
}
