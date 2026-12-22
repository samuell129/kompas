import { afterDate, firstDate, formatRepeat, monthlyShare, parseRepeat, repeatLabel, type Repeat } from '../../src/days/repeat';

const r = (s: string) => parseRepeat(s) as Repeat;

test('a rule is one short text, read back the same; anything else is no rule', () => {
  for (const s of ['1 day', '14 day', '1 week 1,4', '2 week 3', '1 month 31', '3 month 15', '1 year 29'])
    expect(formatRepeat(r(s))).toBe(s);
  for (const s of ['', '0 day', 'often', '1 week 9', '-1 day', '1.5 day', undefined, 7, '100000 day'])
    expect(parseRepeat(s)).toBeUndefined();
});

test('the next date comes after the old one, also when ticked early', () => {
  expect(afterDate(r('1 week 4'), '2026-12-24', '2026-12-22')).toBe('2026-12-31');
  expect(afterDate(r('1 day'), '2026-12-22', '2026-12-22')).toBe('2026-12-23');
});

test('missed ones are skipped: the next is the first after today', () => {
  expect(afterDate(r('1 week 4'), '2026-11-26', '2026-12-22')).toBe('2026-12-24');
  expect(afterDate(r('1 month 21'), '2026-08-21', '2026-12-22')).toBe('2027-01-21');
  expect(afterDate(r('3 day'), '2026-12-01', '2026-12-22')).toBe('2026-12-25');
  expect(afterDate(r('1 day'), '1999-01-01', '2026-12-22')).toBe('2026-12-23');
});

test('several weekdays, and every second week', () => {
  expect(afterDate(r('1 week 1,4'), '2026-12-21', '2026-12-21')).toBe('2026-12-24');
  expect(afterDate(r('1 week 1,4'), '2026-12-24', '2026-12-24')).toBe('2026-12-28');
  expect(afterDate(r('2 week 1,4'), '2026-12-21', '2026-12-21')).toBe('2026-12-24');
  expect(afterDate(r('2 week 1,4'), '2026-12-24', '2026-12-24')).toBe('2027-01-04');
});

test('the 31st stays the 31st after a short month', () => {
  expect(afterDate(r('1 month 31'), '2027-01-31', '2027-01-31')).toBe('2027-02-28');
  expect(afterDate(r('1 month 31'), '2027-02-28', '2027-02-28')).toBe('2027-03-31');
  expect(afterDate(r('1 year 29'), '2028-02-29', '2028-02-29')).toBe('2029-02-28');
  expect(afterDate(r('1 year 29'), '2031-02-28', '2031-02-28')).toBe('2032-02-29');
});

test('a date moved by hand is followed', () => {
  expect(afterDate(r('1 month 31'), '2027-01-10', '2027-01-10')).toBe('2027-02-10');
});

test('counted from the day it is done', () => {
  expect(afterDate(r('14 day'), '2026-12-01', '2026-12-22', true)).toBe('2027-01-05');
  expect(afterDate(r('1 month 1'), '2026-12-01', '2026-12-22', true)).toBe('2027-01-22');
  expect(afterDate(r('1 week 4'), '2026-12-01', '2026-12-22', true)).toBe('2026-12-29');
});

test('a task without a date starts on the first day that fits', () => {
  expect(firstDate(r('1 week 4'), '2026-12-22')).toBe('2026-12-24');
  expect(firstDate(r('1 week 2'), '2026-12-22')).toBe('2026-12-22');
  expect(firstDate(r('1 day'), '2026-12-22')).toBe('2026-12-22');
});

test('labels', () => {
  const label = (s: string, date?: string, done = false) => repeatLabel(r(s), date, done);
  expect(label('1 day')).toBe('Every day');
  expect(label('14 day')).toBe('Every 14 days');
  expect(label('14 day', undefined, true)).toBe('14 days after done');
  expect(label('1 week 4')).toBe('Every Thursday');
  expect(label('1 week 1,4')).toBe('Every Mon, Thu');
  expect(label('1 week 1,2,3,4,5')).toBe('Every weekday');
  expect(label('2 week 4')).toBe('Every 2 weeks, Thu');
  expect(label('1 month 21', '2026-12-21')).toBe('Monthly, 21st');
  expect(label('1 month 31', '2027-02-28')).toBe('Monthly, 31st');
  expect(label('3 month 2', '2026-12-02')).toBe('Every 3 months, 2nd');
  expect(label('1 year 15', '2027-03-15')).toBe('Yearly, 15 Mar');
  expect(label('1 month 1', undefined, true)).toBe('1 month after done');
});

test('what a payment comes to a month', () => {
  expect(monthlyShare(r('1 month 1'), 14500)).toBe(14500);
  expect(monthlyShare(r('3 month 1'), 900)).toBe(300);
  expect(monthlyShare(r('1 year 1'), 9840)).toBe(820);
});
