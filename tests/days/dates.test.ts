import { dayKey, greeting, isoWeek, isRealDate } from '../../src/days/dates';

test('dayKey uses the local date', () => {
  expect(dayKey(new Date(2026, 11, 8, 23, 59))).toBe('2026-12-08');
  expect(dayKey(new Date(2026, 0, 5, 0, 1))).toBe('2026-01-05');
});

test.each([
  [new Date(2026, 11, 8), 50],
  [new Date(2027, 0, 1), 53],
  [new Date(2027, 0, 4), 1],
  [new Date(2026, 0, 1), 1],
])('isoWeek(%s) = %s', (d, w) => expect(isoWeek(d)).toBe(w));

test.each([
  [4, 'Good night'],
  [5, 'Good morning'],
  [11, 'Good morning'],
  [12, 'Good afternoon'],
  [17, 'Good afternoon'],
  [18, 'Good evening'],
  [23, 'Good evening'],
])('greeting at %s h is %s', (h, g) => expect(greeting(new Date(2026, 11, 8, h))).toBe(g));

import { addDays, monthGrid, parseKey, weekDays } from '../../src/days/dates';

test('addDays crosses months and years', () => {
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  expect(addDays('2026-10-25', 1)).toBe('2026-10-26'); // daylight saving ends that night
});

test('parseKey gives local midnight', () => {
  const d = parseKey('2026-12-08');
  expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()]).toEqual([2026, 11, 8, 0]);
});

test('weekDays of 2026-12-08 is 2026-12-07 … 2026-12-13', () => {
  expect(weekDays('2026-12-08')).toEqual([
    '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13',
  ]);
});

test('monthGrid(2026, 11): first row week 49 starting 2026-11-30, last row week 53 ending 2027-01-03', () => {
  const g = monthGrid(2026, 11);
  expect(g).toHaveLength(5);
  expect(g[0]).toEqual({ week: 49, days: ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06'] });
  expect(g[4].week).toBe(53);
  expect(g[4].days[6]).toBe('2027-01-03');
});

test('isRealDate refuses 2026-13-45 and 2026-02-30, accepts 2028-02-29', () => {
  expect(isRealDate('2026-13-45')).toBe(false);
  expect(isRealDate('2026-02-30')).toBe(false);
  expect(isRealDate('2028-02-29')).toBe(true);
  expect(isRealDate('2026-1-5')).toBe(false);
});
