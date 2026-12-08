process.env.TZ = 'Europe/Prague';
import { eventDays, fromGoogle, toGoogle, type CalEvent } from '../../src/calendar/event';

const timed = (start: string, end: string): CalEvent => ({ id: 'e', calendarId: 'c', title: 'T', start, end, allDay: false });

test('a timed event at 09:00 Prague in winter and in summer reads 09:00', () => {
  const winter = fromGoogle({ id: 'a', calendarId: 'c', summary: 'Dentist', start: { dateTime: '2026-10-25T09:00:00+01:00' }, end: { dateTime: '2026-10-25T10:00:00+01:00' } });
  expect(winter).toMatchObject({ start: '2026-10-25 09:00', end: '2026-10-25 10:00', allDay: false, title: 'Dentist' });
  const summer = fromGoogle({ id: 'b', calendarId: 'c', start: { dateTime: '2026-03-29T09:00:00+02:00' }, end: { dateTime: '2026-03-29T09:30:00+02:00' } });
  expect(summer).toMatchObject({ start: '2026-03-29 09:00', end: '2026-03-29 09:30' });
  // UTC from Google reads as local time too
  expect(fromGoogle({ id: 'c', calendarId: 'c', start: { dateTime: '2026-07-01T07:00:00Z' }, end: { dateTime: '2026-07-01T08:00:00Z' } }).start).toBe('2026-07-01 09:00');
});

test('a three-day all-day event ends on its third day and goes back to Google unchanged', () => {
  const e = fromGoogle({ id: 'x', calendarId: 'c', summary: 'Holiday', start: { date: '2026-12-24' }, end: { date: '2026-12-27' } }, '#ff0000');
  expect(e).toMatchObject({ start: '2026-12-24', end: '2026-12-26', allDay: true, color: '#ff0000' });
  expect(eventDays(e)).toEqual(['2026-12-24', '2026-12-25', '2026-12-26']);
  expect(toGoogle(e)).toEqual({ summary: 'Holiday', start: { date: '2026-12-24' }, end: { date: '2026-12-27' } });
});

test('toGoogle sends local times with Europe/Prague', () => {
  expect(toGoogle({ ...timed('2026-10-25 09:00', '2026-10-25 10:30'), location: 'Brno', description: 'x' })).toEqual({
    summary: 'T',
    start: { dateTime: '2026-10-25T09:00:00', timeZone: 'Europe/Prague' },
    end: { dateTime: '2026-10-25T10:30:00', timeZone: 'Europe/Prague' },
    location: 'Brno',
    description: 'x',
  });
});

test('a timed event 23:00–00:00 touches one day; 22:00–02:00 touches two', () => {
  expect(eventDays(timed('2026-12-08 23:00', '2026-12-09 00:00'))).toEqual(['2026-12-08']);
  expect(eventDays(timed('2026-12-08 22:00', '2026-12-09 02:00'))).toEqual(['2026-12-08', '2026-12-09']);
});

test('an event without a title is "(No title)"; a repeating one keeps its series id', () => {
  const e = fromGoogle({ id: 'i', calendarId: 'c', recurringEventId: 's', start: { date: '2026-12-08' }, end: { date: '2026-12-09' } });
  expect(e.title).toBe('(No title)');
  expect(e.recurringEventId).toBe('s');
});
