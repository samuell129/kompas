import { calendarForArea, captureEvent, captureTask, readCapture, readingLabel } from '../../src/capture/read';

// Friday 18 December 2026, 09:00.
const NOW = new Date(2026, 11, 18, 9, 0);
const read = (text: string) => readCapture(text, NOW);

describe('readCapture', () => {
  test('the draft example: "zubař zítra 10:00 #family" is an event in Family on Sat 19 Dec at 10:00', () => {
    expect(read('zubař zítra 10:00 #family')).toEqual({
      title: 'zubař',
      body: '',
      kind: 'event',
      day: '2026-12-19',
      start: '10:00',
      area: 'family',
    });
  });

  test('plain text is an idea and keeps its words', () => {
    expect(read('call mum')).toEqual({ title: 'call mum', body: '', kind: 'idea' });
  });

  test('today, tomorrow and the day after, in Czech and English (accents optional)', () => {
    expect(read('dentist tomorrow')).toMatchObject({ title: 'dentist', kind: 'task', day: '2026-12-19' });
    expect(read('dnes nákup')).toMatchObject({ title: 'nákup', day: '2026-12-18' });
    expect(read('zitra pošta')).toMatchObject({ day: '2026-12-19' });
    expect(read('pozítří výlet')).toMatchObject({ title: 'výlet', day: '2026-12-20' });
  });

  test('a weekday is the next such day; today’s own name means next week', () => {
    expect(read('v pátek nákup')).toMatchObject({ title: 'nákup', kind: 'task', day: '2026-12-25' });
    expect(read('meeting monday')).toMatchObject({ title: 'meeting', day: '2026-12-21' });
    expect(read('pondělí porada')).toMatchObject({ day: '2026-12-21' });
    expect(read('ve středu kino')).toMatchObject({ title: 'kino', day: '2026-12-23' });
  });

  test('short weekday names count only next to a time, so "po obědě" stays words', () => {
    expect(read('pá 14:00 porada')).toMatchObject({ title: 'porada', kind: 'event', day: '2026-12-25', start: '14:00' });
    expect(read('meeting mon 9:30-11')).toMatchObject({ title: 'meeting', day: '2026-12-21', start: '09:30', end: '11:00' });
    expect(read('zavolat po obědě')).toEqual({ title: 'zavolat po obědě', body: '', kind: 'idea' });
    expect(read('we sat down')).toMatchObject({ kind: 'idea' });
  });

  test('dates: 21.12., 21. 12., 21 Dec, 2026-12-21; a day already past this year is next year', () => {
    expect(read('21.12. dárky')).toMatchObject({ title: 'dárky', kind: 'task', day: '2026-12-21' });
    expect(read('dárky 21. 12.')).toMatchObject({ title: 'dárky', day: '2026-12-21' });
    expect(read('party 21 Dec')).toMatchObject({ title: 'party', day: '2026-12-21' });
    expect(read('2026-12-21 x')).toMatchObject({ title: 'x', day: '2026-12-21' });
    expect(read('revize 2.1.')).toMatchObject({ day: '2027-01-02' });
    expect(read('revize 15.12.')).toMatchObject({ day: '2027-12-15' });
    expect(read('revize 15.12.2026')).toMatchObject({ day: '2026-12-15' });
    expect(read('meet 31.2.')).toMatchObject({ kind: 'idea' }); // no such day
  });

  test('times: 14.30, 10h, v 10, at 3pm; with no day, today or tomorrow if the time has passed', () => {
    expect(read('14.30 call')).toMatchObject({ title: 'call', kind: 'event', day: '2026-12-18', start: '14:30' });
    expect(read('8:00 run')).toMatchObject({ day: '2026-12-19', start: '08:00' });
    expect(read('kadeřník v 10')).toMatchObject({ title: 'kadeřník', day: '2026-12-18', start: '10:00' });
    expect(read('gym 18h')).toMatchObject({ title: 'gym', start: '18:00' });
    expect(read('call bob at 3pm')).toMatchObject({ title: 'call bob', start: '15:00' });
    expect(read('zítra 10')).toMatchObject({ kind: 'task', title: '10' }); // a bare number is not a time
  });

  test('a range gives start and end; without one the event has no end (it lasts an hour)', () => {
    expect(read('gym 10:00–11:30')).toMatchObject({ start: '10:00', end: '11:30' });
    expect(read('gym 10-11')).toMatchObject({ start: '10:00', end: '11:00' });
    expect(read('gym 10:00')).not.toHaveProperty('end');
  });

  test('#area and !priority make a task; #family stays only on events (a task gets Personal)', () => {
    expect(read('fix printer #work !high')).toEqual({ title: 'fix printer', body: '', kind: 'task', area: 'work', priority: 'high' });
    expect(read('#práce report')).toMatchObject({ area: 'work' });
    expect(read('groceries #rodina')).toMatchObject({ kind: 'task', area: 'personal' });
    expect(read('!! pay rent')).toMatchObject({ title: 'pay rent', priority: 'high' });
    expect(read('tidy !low')).toMatchObject({ priority: 'low' });
    expect(read('great idea!')).toEqual({ title: 'great idea!', body: '', kind: 'idea' });
    expect(read('#unknown tag')).toEqual({ title: '#unknown tag', body: '', kind: 'idea' });
  });

  test('a link is never read', () => {
    expect(read('https://a.cz/zitra-10:00 zítra')).toMatchObject({ kind: 'idea' });
  });

  test('only the first line is read; the rest is the body', () => {
    expect(read('zubař zítra 10:00\nbring the card')).toMatchObject({ title: 'zubař', body: 'bring the card', kind: 'event' });
  });
});

describe('readingLabel', () => {
  test('day, time or range, priority, area', () => {
    expect(readingLabel(read('zubař zítra 10:00 #family'))).toBe('Sat 19 Dec, 10:00, Family');
    expect(readingLabel(read('gym zítra 10-11:30'))).toBe('Sat 19 Dec, 10:00–11:30');
    expect(readingLabel(read('fix printer #work !high'))).toBe('High priority, Work');
    expect(readingLabel(read('dentist tomorrow'))).toBe('Sat 19 Dec');
  });
});

describe('what a reading becomes', () => {
  test('an event lasts an hour without an end, and an end before the start is the next day', () => {
    expect(captureEvent(read('zubař zítra 10:00 #family'))).toEqual({
      title: 'zubař',
      start: '2026-12-19 10:00',
      end: '2026-12-19 11:00',
      allDay: false,
    });
    expect(captureEvent(read('party zítra 22-1'))).toMatchObject({ start: '2026-12-19 22:00', end: '2026-12-20 01:00' });
    expect(captureEvent(read('late zítra 23:30'))).toMatchObject({ end: '2026-12-20 00:30' });
    expect(captureEvent(read('zubař zítra 10:00\nbring the card'))).toMatchObject({ description: 'bring the card' });
  });

  test('the calendar: the first shown Google calendar of the area, else the one new events go to', () => {
    const calendars = [
      { id: 'a', show: true, area: 'personal' as const },
      { id: 'f-hidden', show: false, area: 'family' as const },
      { id: 'f', show: true, area: 'family' as const },
    ];
    expect(calendarForArea(calendars, 'family', 'main')).toBe('f');
    expect(calendarForArea(calendars, 'work', 'main')).toBe('main');
    expect(calendarForArea(calendars, undefined, 'main')).toBe('main');
  });

  test('a task: title, open, the priority, the area, planned day (and time when there is no calendar)', () => {
    expect(captureTask(read('fix printer zítra #work !high'))).toEqual({
      title: 'fix printer',
      status: 'open',
      priority: 'high',
      area: 'work',
      planned: '2026-12-19',
    });
    expect(captureTask(read('zubař zítra 10:00 #family'))).toEqual({
      title: 'zubař',
      status: 'open',
      priority: 'normal',
      area: 'personal',
      planned: '2026-12-19 10:00',
    });
  });
});

describe('words and prices are not days or times', () => {
  test('a name or an ordinary word is not a month', () => {
    for (const x of ['Zavolat Martin 10', 'koupit 10 nových šroubů', '5 decek', 'Marie 3', '10 srpenů', '3 octové'])
      expect(read(x)).toEqual({ title: x, body: '', kind: 'idea' });
    expect(read('party 3 March')).toMatchObject({ title: 'party', day: '2027-03-03' });
    expect(read('sept 5 school')).toMatchObject({ title: 'school', day: '2027-09-05' });
    expect(read('June 5')).toMatchObject({ day: '2027-06-05' });
  });
  test('a price with a dot is not a time', () => {
    for (const x of ['zaplatit 1.50', 'káva 14.30 Kč', 'káva 12.90', 'lunch 14.30 eur', 'lunch €12.30', 'buy milk 2.15'])
      expect(read(x)).toEqual({ title: x, body: '', kind: 'idea' });
    expect(read('zaplatit 1.50 zítra')).toMatchObject({ kind: 'task', title: 'zaplatit 1.50', day: '2026-12-19' });
    expect(read('zubař 14.30')).toMatchObject({ kind: 'event', start: '14:30' });
    expect(read('zubař zítra 9.20')).toMatchObject({ kind: 'event', title: 'zubař', start: '09:20' });
    expect(read('zubař v 9.20')).toMatchObject({ kind: 'event', title: 'zubař', start: '09:20' });
    expect(read('zubař po 9.20')).toMatchObject({ kind: 'event', day: '2026-12-21', start: '09:20' });
    expect(read('zubař 21.12. 9.20')).toMatchObject({ kind: 'event', day: '2026-12-21', start: '09:20' });
  });
});
