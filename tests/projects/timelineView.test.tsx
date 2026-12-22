// The timeline's day columns across the end of summer time (25 Oct 2026 in Central Europe).
process.env.TZ = 'Europe/Prague';
import { dayKey } from '../../src/days/dates';
import { dayColumns } from '../../src/projects/Timeline';
import { MAX_DAYS, timelineRows } from '../../src/projects/timelineData';
import { toProject } from '../../src/projects/project';
import type { IndexEntry } from '../../src/data/fileIndex';

test('day columns stay in step across the October clock change (final review I-8)', () => {
  expect(dayColumns('2026-10-23', 6).map(dayKey)).toEqual([
    '2026-10-23',
    '2026-10-24',
    '2026-10-25',
    '2026-10-26',
    '2026-10-27',
    '2026-10-28',
  ]);
});

test('a mistyped year does not make thousands of days (final review M-1)', () => {
  const p = toProject({
    fields: { id: 'P', name: 'K', due: '2062-12-10' },
    body: '',
    path: 'projects/k.md',
    folder: 'projects',
  } as unknown as IndexEntry);
  const tl = timelineRows(p, [], new Date(2026, 11, 8, 9, 0));
  expect(tl.range.from).toBe('2026-12-06');
  expect(tl.clipped).toBe(true);
  const days = (Date.parse(tl.range.to) - Date.parse(tl.range.from)) / 86_400_000 + 1;
  expect(days).toBeLessThanOrEqual(MAX_DAYS);
});

test('a project due with a time still draws its due line on that day', () => {
  const p = toProject({
    fields: { id: 'P', name: 'K', due: '2026-12-31 09:00' },
    body: '',
    path: 'projects/k.md',
    folder: 'projects',
  } as unknown as IndexEntry);
  const tl = timelineRows(p, [], new Date(2026, 11, 8, 9, 0));
  expect(tl.dueDay).toBe('2026-12-31');
});

test('a project longer than the drawing still shows today', () => {
  const p = toProject({
    fields: { id: 'P', name: 'K', start: '2025-01-01', due: '2027-12-31' },
    body: '',
    path: 'projects/k.md',
    folder: 'projects',
  } as unknown as IndexEntry);
  const today = '2026-12-08';
  const tl = timelineRows(p, [], new Date(2026, 11, 8, 9, 0));
  expect(tl.clipped).toBe(true);
  expect(tl.range.from < today && today < tl.range.to).toBe(true);
  expect((Date.parse(tl.range.to) - Date.parse(tl.range.from)) / 86_400_000 + 1).toBe(MAX_DAYS);
  // one that ends soon keeps as much of its past as fits
  const q = toProject({
    fields: { id: 'Q', name: 'Q', start: '2025-01-01', due: '2026-12-20' },
    body: '',
    path: 'projects/q.md',
    folder: 'projects',
  } as unknown as IndexEntry);
  expect(timelineRows(q, [], new Date(2026, 11, 8, 9, 0)).range.to).toBe('2026-12-22');
});
