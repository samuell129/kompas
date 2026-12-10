// The owner away from Prague (review finding I-2): event times read and save in Prague time, never in
// the device's own zone, so saving an unchanged event from another zone never moves it. Jest cannot
// switch the process's time zone per file, so the device zone is faked through Date's local getters.
import { fromGoogle, toGoogle } from '../../src/calendar/event';

afterEach(() => jest.restoreAllMocks());

function deviceInLondon() {
  // London is one hour behind Prague in December.
  const realHours = Date.prototype.getHours;
  jest.spyOn(Date.prototype, 'getHours').mockImplementation(function (this: Date) {
    return (realHours.call(this) + 23) % 24;
  });
}

test('a 10:00 Prague event reads as 10:00 on a device in another zone', () => {
  deviceInLondon();
  const e = fromGoogle({
    id: 'x',
    calendarId: 'A',
    start: { dateTime: '2026-12-10T10:00:00+01:00' },
    end: { dateTime: '2026-12-10T11:00:00+01:00' },
  });
  expect(e.start).toBe('2026-12-10 10:00');
  expect(e.end).toBe('2026-12-10 11:00');
});

test('saving it back unchanged keeps 10:00 Prague time', () => {
  deviceInLondon();
  const e = fromGoogle({
    id: 'x',
    calendarId: 'A',
    start: { dateTime: '2026-12-10T09:00:00Z' },
    end: { dateTime: '2026-12-10T10:00:00Z' },
  });
  expect(toGoogle(e).start).toEqual({ dateTime: '2026-12-10T10:00:00', timeZone: 'Europe/Prague' });
});

test('summer time: 09:00 Prague on 29 March 2026 reads as 09:00; winter on 25 October as 09:00', () => {
  expect(
    fromGoogle({ id: 'x', calendarId: 'A', start: { dateTime: '2026-03-29T07:00:00Z' }, end: { dateTime: '2026-03-29T08:00:00Z' } }).start,
  ).toBe('2026-03-29 09:00');
  expect(
    fromGoogle({ id: 'x', calendarId: 'A', start: { dateTime: '2026-10-25T08:00:00Z' }, end: { dateTime: '2026-10-25T09:00:00Z' } }).start,
  ).toBe('2026-10-25 09:00');
});
