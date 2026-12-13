import { monthsOf, parsePeriod, periodOf, shiftPeriod, weeksOf } from '../../src/reviews/period';

test('periodOf week: 2026-12-31 and 2027-01-01 are 2026-W53; 2024-12-30 is 2025-W01', () => {
  expect(periodOf('week', '2026-12-31').key).toBe('2026-W53');
  expect(periodOf('week', '2027-01-01').key).toBe('2026-W53');
  expect(periodOf('week', '2024-12-30').key).toBe('2025-W01');
});

test('periodOf month, quarter, year', () => {
  expect(periodOf('month', '2026-12-13').key).toBe('2026-12');
  expect(periodOf('quarter', '2026-12-13').key).toBe('2026-Q4');
  expect(periodOf('quarter', '2026-04-01').key).toBe('2026-Q2');
  expect(periodOf('year', '2026-12-13').key).toBe('2026');
});

test('parsePeriod round-trips every kind and rejects junk', () => {
  for (const k of ['2026-W50', '2026-W01', '2026-W53', '2026-12', '2026-01', '2026-Q4', '2026']) expect(parsePeriod(k)?.key).toBe(k);
  for (const k of ['2026-W54', '2025-W53', '2026-W00', '2026-13', '2026-00', '2026-Q5', '2026-Q0', 'x', '', '26'])
    expect(parsePeriod(k)).toBeNull();
});

test('days: a week has 7, Feb 2028 has 29, Q4 2026 runs 2026-10-01..2026-12-31', () => {
  const w = parsePeriod('2026-W50')!;
  expect(w.days).toHaveLength(7);
  expect([w.start, w.end]).toEqual(['2026-12-07', '2026-12-13']);
  expect(parsePeriod('2028-02')!.days).toHaveLength(29);
  const q = parsePeriod('2026-Q4')!;
  expect([q.start, q.end, q.days.length]).toEqual(['2026-10-01', '2026-12-31', 92]);
  expect(parsePeriod('2026')!.days).toHaveLength(365);
});

test('labels', () => {
  expect(parsePeriod('2026-W50')!.label).toBe('Week 50 · 7–13 Dec 2026');
  expect(parsePeriod('2026-W49')!.label).toBe('Week 49 · 30 Nov – 6 Dec 2026');
  expect(parsePeriod('2026-W01')!.label).toBe('Week 1 · 29 Dec 2025 – 4 Jan 2026');
  expect(parsePeriod('2026-12')!.label).toBe('December 2026');
  expect(parsePeriod('2026-Q4')!.label).toBe('Q4 2026');
  expect(parsePeriod('2026')!.label).toBe('2026');
});

test('shiftPeriod crosses years: 2026-W53 +1 is 2027-W01; 2026-01 -1 is 2025-12', () => {
  expect(shiftPeriod(parsePeriod('2026-W53')!, 1).key).toBe('2027-W01');
  expect(shiftPeriod(parsePeriod('2026-W50')!, -1).key).toBe('2026-W49');
  expect(shiftPeriod(parsePeriod('2026-01')!, -1).key).toBe('2025-12');
  expect(shiftPeriod(parsePeriod('2026-Q4')!, 1).key).toBe('2027-Q1');
  expect(shiftPeriod(parsePeriod('2026')!, -1).key).toBe('2025');
});

test('weeksOf(2026-12) starts with 2026-W49 and ends with 2026-W53; monthsOf(2026-Q4) is 10, 11, 12', () => {
  const ws = weeksOf(parsePeriod('2026-12')!).map((p) => p.key);
  expect(ws[0]).toBe('2026-W49');
  expect(ws[ws.length - 1]).toBe('2026-W53');
  expect(monthsOf(parsePeriod('2026-Q4')!).map((p) => p.key)).toEqual(['2026-10', '2026-11', '2026-12']);
  expect(monthsOf(parsePeriod('2026')!)).toHaveLength(12);
});
