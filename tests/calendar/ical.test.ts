import ICAL from 'ical.js';
import { icalEvents, icalName } from '../../src/calendar/ical';

const cal = (...lines: string[]) =>
  ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//test//EN', ...lines, 'END:VCALENDAR'].join('\r\n') + '\r\n';
const ev = (...lines: string[]) => ['BEGIN:VEVENT', 'DTSTAMP:20261201T000000Z', ...lines, 'END:VEVENT'];

const NEW_YORK = [
  'BEGIN:VTIMEZONE',
  'TZID:America/New_York',
  'BEGIN:DAYLIGHT',
  'TZOFFSETFROM:-0500',
  'TZOFFSETTO:-0400',
  'TZNAME:EDT',
  'DTSTART:19700308T020000',
  'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU',
  'END:DAYLIGHT',
  'BEGIN:STANDARD',
  'TZOFFSETFROM:-0400',
  'TZOFFSETTO:-0500',
  'TZNAME:EST',
  'DTSTART:19701101T020000',
  'RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU',
  'END:STANDARD',
  'END:VTIMEZONE',
];

const DEC = ['2026-12-01', '2027-01-01'] as const;
const read = (text: string, from: string = DEC[0], to: string = DEC[1]) => icalEvents(text, 'ical:a', '#E8590C', from, to);

describe('icalName', () => {
  test('reads the calendar name', () => {
    expect(icalName(cal('X-WR-CALNAME:Family'))).toBe('Family');
  });
  test('no name → null', () => {
    expect(icalName(cal())).toBeNull();
  });
  test('garbage → null', () => {
    expect(icalName('<html>nope</html>')).toBeNull();
  });
});

describe('icalEvents', () => {
  test('a timed event in UTC reads in Prague time, read only', () => {
    const [e] = read(cal(...ev('UID:one', 'SUMMARY:Dentist', 'LOCATION:Brno', 'DTSTART:20261215T080000Z', 'DTEND:20261215T090000Z')));
    expect(e).toEqual({
      id: 'one',
      calendarId: 'ical:a',
      color: '#E8590C',
      title: 'Dentist',
      location: 'Brno',
      start: '2026-12-15 09:00',
      end: '2026-12-15 10:00',
      allDay: false,
      readOnly: true,
    });
  });

  test('a zoned event moves to Prague time', () => {
    const [e] = read(
      cal(...NEW_YORK, ...ev('UID:ny', 'DTSTART;TZID=America/New_York:20261215T090000', 'DTEND;TZID=America/New_York:20261215T100000')),
    );
    expect(e.start).toBe('2026-12-15 15:00');
    expect(e.end).toBe('2026-12-15 16:00');
  });

  test('a floating time is a Prague time', () => {
    const [e] = read(cal(...ev('UID:f', 'DTSTART:20261215T090000', 'DTEND:20261215T093000')));
    expect([e.start, e.end]).toEqual(['2026-12-15 09:00', '2026-12-15 09:30']);
  });

  test('no title reads (No title)', () => {
    expect(read(cal(...ev('UID:t', 'DTSTART:20261215T090000')))[0].title).toBe('(No title)');
  });

  test('an all-day event ends on its last day', () => {
    const [e] = read(cal(...ev('UID:x', 'SUMMARY:Christmas', 'DTSTART;VALUE=DATE:20261224', 'DTEND;VALUE=DATE:20261227')));
    expect(e).toMatchObject({ start: '2026-12-24', end: '2026-12-26', allDay: true });
    const [one] = read(cal(...ev('UID:y', 'DTSTART;VALUE=DATE:20261210')));
    expect(one).toMatchObject({ start: '2026-12-10', end: '2026-12-10', allDay: true });
  });

  test('a weekly event repeating forever gives only this month, quickly', () => {
    const t0 = Date.now();
    const list = read(cal(...ev('UID:w', 'SUMMARY:Gym', 'DTSTART:20200106T100000', 'DTEND:20200106T110000', 'RRULE:FREQ=WEEKLY')));
    expect(Date.now() - t0).toBeLessThan(1000);
    expect(list.map((e) => e.start)).toEqual(['2026-12-07 10:00', '2026-12-14 10:00', '2026-12-21 10:00', '2026-12-28 10:00']);
    expect(list.map((e) => e.id)).toEqual(['w~2026-12-07 10:00', 'w~2026-12-14 10:00', 'w~2026-12-21 10:00', 'w~2026-12-28 10:00']);
  });

  test('EXDATE removes an occurrence and RECURRENCE-ID moves one', () => {
    const text = cal(
      ...ev(
        'UID:r',
        'SUMMARY:Choir',
        'DTSTART:20261201T180000',
        'DTEND:20261201T190000',
        'RRULE:FREQ=WEEKLY;COUNT=4',
        'EXDATE:20261208T180000',
      ),
      ...ev('UID:r', 'SUMMARY:Choir (moved)', 'RECURRENCE-ID:20261215T180000', 'DTSTART:20261216T200000', 'DTEND:20261216T210000'),
    );
    expect(read(text).map((e) => [e.start, e.title])).toEqual([
      ['2026-12-01 18:00', 'Choir'],
      ['2026-12-16 20:00', 'Choir (moved)'],
      ['2026-12-22 18:00', 'Choir'],
    ]);
  });

  test('an occurrence moved into the month from after it is shown; one moved out of the month is not', () => {
    const text = cal(
      ...ev('UID:m', 'SUMMARY:Choir', 'DTSTART:20261201T180000', 'DTEND:20261201T190000', 'RRULE:FREQ=WEEKLY'),
      ...ev('UID:m', 'SUMMARY:Choir (pulled in)', 'RECURRENCE-ID:20270105T180000', 'DTSTART:20261230T200000', 'DTEND:20261230T210000'),
      ...ev('UID:m', 'SUMMARY:Choir (pushed out)', 'RECURRENCE-ID:20261229T180000', 'DTSTART:20270112T200000', 'DTEND:20270112T210000'),
    );
    expect(read(text).map((e) => [e.start, e.title])).toEqual([
      ['2026-12-01 18:00', 'Choir'],
      ['2026-12-08 18:00', 'Choir'],
      ['2026-12-15 18:00', 'Choir'],
      ['2026-12-22 18:00', 'Choir'],
      ['2026-12-30 20:00', 'Choir (pulled in)'],
    ]);
    expect(read(text, '2027-01-01', '2027-02-01').map((e) => [e.start, e.title])).toEqual([
      ['2027-01-12 18:00', 'Choir'],
      ['2027-01-12 20:00', 'Choir (pushed out)'],
      ['2027-01-19 18:00', 'Choir'],
      ['2027-01-26 18:00', 'Choir'],
    ]);
  });

  test('events without a UID each show, with ids that stay the same on the next read', () => {
    const text = cal(
      ...ev('SUMMARY:Lunch', 'DTSTART:20261210T120000', 'DTEND:20261210T130000'),
      ...ev('SUMMARY:Lunch', 'DTSTART:20261210T120000', 'DTEND:20261210T130000'),
      ...ev('SUMMARY:Walk', 'DTSTART:20261211T120000', 'DTEND:20261211T130000'),
    );
    const list = read(text);
    expect(list.map((e) => e.title)).toEqual(['Lunch', 'Lunch', 'Walk']);
    expect(new Set(list.map((e) => e.id)).size).toBe(3);
    expect(list.every((e) => e.id.length > 0)).toBe(true);
    expect(read(text + ' ').map((e) => e.id)).toEqual(list.map((e) => e.id)); // parsed again: the same ids
  });

  test('an event overlapping the start is included; one ending exactly at the start is not', () => {
    const text = cal(
      ...ev('UID:over', 'DTSTART:20261130T200000', 'DTEND:20261202T080000'),
      ...ev('UID:before', 'DTSTART:20261130T220000', 'DTEND:20261201T000000'),
      ...ev('UID:after', 'DTSTART:20270101T000000', 'DTEND:20270101T010000'),
    );
    expect(read(text).map((e) => e.id)).toEqual(['over']);
  });

  test('garbage → []', () => {
    expect(read('<html>nope</html>')).toEqual([]);
    expect(read('')).toEqual([]);
  });
});

describe('final review fixes', () => {
  test('a moved occurrence belongs only to its own series (two series in the same slot)', () => {
    const text = cal(
      ...ev('UID:a', 'SUMMARY:Standup', 'DTSTART:20261207T090000', 'DTEND:20261207T091500', 'RRULE:FREQ=DAILY;COUNT=10'),
      ...ev('UID:b', 'SUMMARY:Sync', 'DTSTART:20261207T090000', 'DTEND:20261207T100000', 'RRULE:FREQ=WEEKLY;COUNT=3'),
      ...ev('UID:b', 'SUMMARY:Sync moved', 'RECURRENCE-ID:20261214T090000', 'DTSTART:20261214T110000', 'DTEND:20261214T120000'),
    );
    const on14 = read(text).filter((e) => e.start.startsWith('2026-12-14'));
    expect(on14.map((e) => [e.start, e.title])).toEqual([
      ['2026-12-14 09:00', 'Standup'],
      ['2026-12-14 11:00', 'Sync moved'],
    ]);
  });

  test('a feed of 10 000 events reads in under 5 seconds (11.4 s before the fix)', () => {
    const many: string[] = [];
    for (let i = 0; i < 10000; i++) {
      const d = new Date(Date.UTC(2020, 0, 1) + i * 3600_000 * 7);
      const z = d.toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
      many.push(...ev(`UID:n${i}`, `SUMMARY:E${i}`, `DTSTART:${z}`, `DTEND:${z}`));
    }
    const t0 = Date.now();
    read(cal(...many));
    expect(Date.now() - t0).toBeLessThan(5000);
  });

  test('a TZID without its VTIMEZONE still converts from that zone', () => {
    const [e] = read(cal(...ev('UID:ny', 'DTSTART;TZID=America/New_York:20261215T090000', 'DTEND;TZID=America/New_York:20261215T100000')));
    expect([e.start, e.end]).toEqual(['2026-12-15 15:00', '2026-12-15 16:00']);
  });

  test('cancelled events and cancelled occurrences are not shown', () => {
    const text = cal(
      ...ev('UID:c', 'SUMMARY:Canceled: Review', 'STATUS:CANCELLED', 'DTSTART:20261210T090000', 'DTEND:20261210T100000'),
      ...ev('UID:r', 'SUMMARY:Choir', 'DTSTART:20261201T180000', 'DTEND:20261201T190000', 'RRULE:FREQ=WEEKLY;COUNT=3'),
      ...ev(
        'UID:r',
        'SUMMARY:Choir',
        'STATUS:CANCELLED',
        'RECURRENCE-ID:20261208T180000',
        'DTSTART:20261208T180000',
        'DTEND:20261208T190000',
      ),
    );
    expect(read(text).map((e) => e.id)).toEqual(['r~2026-12-01 18:00', 'r~2026-12-15 18:00']);
  });

  test('the same text is parsed once for several months', () => {
    const text = cal(...ev('UID:x', 'DTSTART:20261215T090000'));
    const spy = jest.spyOn(ICAL, 'parse');
    read(text, '2026-11-01', '2026-12-01');
    read(text, '2026-12-01', '2027-01-01');
    read(text, '2027-01-01', '2027-02-01');
    expect(spy).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });
});

test('one broken event does not hide the others', () => {
  const day = (uid: string, d: string) => ev(`UID:${uid}`, `DTSTART;VALUE=DATE:${d}`, `SUMMARY:${uid}`);
  const text = cal(
    ...day('first', '20261210'),
    ...ev('UID:bad1', 'DTSTART:nonsense', 'SUMMARY:bad'),
    ...ev('UID:bad2', 'DTSTART;VALUE=DATE:20261211', 'RRULE:FREQ=SOMETIMES', 'SUMMARY:bad'),
    ...ev('UID:bad3', 'DTSTART:20261211T100000', 'a line without its colon', 'SUMMARY:bad'),
    ...day('last', '20261212'),
  );
  const titles = icalEvents(text, 'c', '#000', '2026-12-01', '2027-01-01').map((e) => e.title);
  expect(titles).toEqual(expect.arrayContaining(['first', 'last']));
});
