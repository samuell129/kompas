process.env.TZ = 'Europe/Prague';
import { thisMonth } from '../../src/settings/CalendarSettings';

afterEach(() => jest.useRealTimers());

test('"this month" is the local month: half past midnight on 1 December is December', () => {
  jest.useFakeTimers({ now: new Date('2026-11-30T23:30:00Z') }); // 00:30 on 1 Dec in Prague
  expect(thisMonth()).toBe('2026-12');
});
