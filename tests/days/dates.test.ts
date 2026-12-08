import { dayKey, greeting, isoWeek } from '../../src/days/dates';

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
