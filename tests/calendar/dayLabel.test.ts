// Phase 6: a month-grid day says its date in words, not "2026-12-19".
import { dayLabel } from '../../src/calendar/MonthView';

test('a day is read as weekday, day and month', () => {
  expect(dayLabel('2026-12-19', { today: '2026-12-18', count: 0 })).toBe('Saturday 19 December');
});

test('today, a holiday and how many items follow the date', () => {
  expect(dayLabel('2026-12-24', { today: '2026-12-24', holiday: 'Štědrý den', count: 2 })).toBe(
    'Thursday 24 December, today, Štědrý den, 2 items',
  );
  expect(dayLabel('2026-12-21', { today: '2026-12-18', count: 1 })).toBe('Monday 21 December, 1 item');
});
