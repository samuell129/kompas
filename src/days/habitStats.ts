// Numbers for the Habits screen: day files by date, a period's average and the heat-map shade.
import type { IndexEntry } from '../data/fileIndex';
import type { Habit } from '../settings/sharedSettings';
import { dayScore, type DayFields } from './dayFields';

const DAY_FILE = /^days\/(\d{4}-\d{2}-\d{2})\.md$/i;

/** Day files by their date key; other files in days/ are ignored. */
export function daysByKey(entries: IndexEntry[]): Map<string, DayFields> {
  const map = new Map<string, DayFields>();
  for (const e of entries) {
    const m = DAY_FILE.exec(e.path);
    if (m) map.set(m[1], e.fields);
  }
  return map;
}

/** Average done-percent of the started days among `keys`; null when none has started. */
export function periodPercent(keys: string[], byKey: Map<string, DayFields>, habits: Habit[]): number | null {
  const percents = keys
    .map((k) => dayScore(byKey.get(k) ?? null, habits, k).percent)
    .filter((p): p is number => p !== null);
  if (!percents.length) return null;
  return Math.round(percents.reduce((a, b) => a + b, 0) / percents.length);
}

/** Heat-map shade: 0 = no file or not started; 1–5 in 20 % steps (0 % is 1). */
export function shade(percent: number | null): 0 | 1 | 2 | 3 | 4 | 5 {
  if (percent === null) return 0;
  return Math.min(5, Math.max(1, Math.ceil(percent / 20))) as 1 | 2 | 3 | 4 | 5;
}
