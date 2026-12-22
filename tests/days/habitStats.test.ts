import { daysByKey, periodPercent, shade } from '../../src/days/habitStats';
import { DEFAULT_SETTINGS } from '../../src/settings/sharedSettings';
import type { IndexEntry } from '../../src/data/fileIndex';

const habits = DEFAULT_SETTINGS.habits; // 7 active
const all = Object.fromEntries(habits.map((h) => [`habit-${h.id}`, true]));

const entry = (key: string, fields: Record<string, unknown>): IndexEntry => ({
  localId: key,
  path: `days/${key}.md`,
  folder: 'days',
  type: 'day',
  fields: { id: key, type: 'day', ...fields },
  body: '',
});

test('daysByKey keys the day files by date and ignores other files', () => {
  const map = daysByKey([entry('2026-12-08', { weight: 80 }), { ...entry('x', {}), path: 'days/readme.md' }]);
  expect([...map.keys()]).toEqual(['2026-12-08']);
  expect(map.get('2026-12-08')!.weight).toBe(80);
});

test('periodPercent skips days without a file: [100 %, no file, 50 %] → 75', () => {
  // an exact 50 %: retire one habit, then 3 of 6
  const six = habits.map((h) => (h.id === 'family' ? { ...h, retired: true } : h));
  const byKey = daysByKey([entry('2026-12-07', all), entry('2026-12-09', { 'habit-workout': true, 'habit-bible': true, 'habit-journal': true })]);
  expect(periodPercent(['2026-12-07', '2026-12-08', '2026-12-09'], byKey, six)).toBe(75);
  expect(periodPercent(['2026-12-08'], byKey, six)).toBeNull();
});

test('a day with only a verse is not started and does not count', () => {
  const byKey = daysByKey([entry('2026-12-07', all), entry('2026-12-08', { verse: 'J 3:16' })]);
  expect(periodPercent(['2026-12-07', '2026-12-08'], byKey, habits)).toBe(100);
});

test('shade: null → 0, 0 → 1, 1–20 → 1, 21–40 → 2, …, 81–100 → 5', () => {
  expect(shade(null)).toBe(0);
  expect(shade(0)).toBe(1);
  expect(shade(1)).toBe(1);
  expect(shade(20)).toBe(1);
  expect(shade(21)).toBe(2);
  expect(shade(40)).toBe(2);
  expect(shade(60)).toBe(3);
  expect(shade(80)).toBe(4);
  expect(shade(81)).toBe(5);
  expect(shade(100)).toBe(5);
});

test('a habit added later leaves the average of the days before it alone', () => {
  const byKey = daysByKey([entry('2026-12-07', all), entry('2026-12-08', all)]);
  const later = [...habits, { id: 'read', name: 'Read', icon: '⭐', color: '#000000', from: '2026-12-09' }];
  expect(periodPercent(['2026-12-07', '2026-12-08'], byKey, later)).toBe(100);
});
