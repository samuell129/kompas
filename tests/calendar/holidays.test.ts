import { easterSunday, holidayOn, holidays } from '../../src/calendar/holidays';

test('Easter Sunday', () => {
  expect(easterSunday(2026)).toBe('2026-04-05');
  expect(easterSunday(2027)).toBe('2027-03-28');
  expect(easterSunday(2030)).toBe('2030-04-21');
});

test('Czech holidays, with the Easter ones', () => {
  expect(holidayOn('2027-03-26')).toBe('Velký pátek');
  expect(holidayOn('2027-03-29')).toBe('Velikonoční pondělí');
  expect(holidayOn('2026-07-06')).toBe('Jan Hus');
  expect(holidayOn('2026-12-25')).toBe('1. svátek vánoční');
  expect(holidayOn('2026-11-17')).toBe('Den boje za svobodu a demokracii');
  expect(holidayOn('2026-12-09')).toBeNull();
});

test('Slovak days off that are not Czech holidays carry (SK)', () => {
  expect(holidayOn('2026-01-06')).toBe('Zjavenie Pána (SK)');
  expect(holidayOn('2026-08-29')).toBe('Výročie SNP (SK)');
  expect(holidayOn('2026-11-01')).toBe('Sviatok všetkých svätých (SK)');
  expect(holidayOn('2026-09-01')).toBeNull(); // a working day in Slovakia now
});

test('15 September is a Slovak day off again from 2027, not in 2026', () => {
  expect(holidayOn('2026-09-15')).toBeNull();
  expect(holidayOn('2027-09-15')).toBe('Sedembolestná Panna Mária (SK)');
});

test('one entry per date, sorted', () => {
  const dates = holidays(2027).map((h) => h.date);
  expect(new Set(dates).size).toBe(dates.length);
  expect([...dates].sort()).toEqual(dates);
});
