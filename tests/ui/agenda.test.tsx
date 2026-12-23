import { screen, waitFor, within } from '@testing-library/react-native';
import { clearEventCache } from '../../src/calendar/eventCache';
import { EventsProvider } from '../../src/calendar/EventsProvider';
import type { HelperClient } from '../../src/calendar/helperClient';
import type { GoogleEvent } from '../../src/calendar/event';
import { AgendaCard } from '../../src/today/cards';
import { createSettingsService } from '../../src/settings/sharedSettings';
import { addTask, withRecords } from '../tasks/fixtures';

jest.mock('expo-router', () => ({ useRouter: () => ({ navigate: jest.fn(), push: jest.fn() }), useFocusEffect: () => undefined }));

beforeEach(() => {
  jest.useFakeTimers({ advanceTimers: true, now: new Date(2026, 11, 8, 12, 0) });
  clearEventCache();
});
afterEach(() => jest.useRealTimers());

const EVENTS: GoogleEvent[] = [
  {
    id: 'e1',
    calendarId: 'A',
    summary: 'Dentist',
    start: { dateTime: '2026-12-08T09:00:00+01:00' },
    end: { dateTime: '2026-12-08T10:00:00+01:00' },
  },
  { id: 'e2', calendarId: 'A', summary: 'Conference', start: { date: '2026-12-08' }, end: { date: '2026-12-09' } },
];

const client = (): HelperClient =>
  ({
    calendars: jest.fn(async () => [{ id: 'A', name: 'Mine', color: '#111111', primary: true }]),
    events: jest.fn(async () => EVENTS),
    create: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
    series: jest.fn(),
    verse: jest.fn(),
    whoami: jest.fn(),
    connectGoogle: jest.fn(),
    disconnectGoogle: jest.fn(),
    members: jest.fn(),
    addMember: jest.fn(),
    removeMember: jest.fn(),
    ical: jest.fn(async () => ICS),
    prices: jest.fn(),
  }) as HelperClient;
const ICS = [
  'BEGIN:VCALENDAR',
  'VERSION:2.0',
  'X-WR-CALNAME:Family',
  'BEGIN:VEVENT',
  'UID:uid@x',
  'DTSTAMP:20261201T000000Z',
  'SUMMARY:Choir',
  'DTSTART:20261207T100000',
  'DTEND:20261207T110000',
  'RRULE:FREQ=WEEKLY',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'UID:p@x',
  'DTSTAMP:20261201T000000Z',
  'SUMMARY:Picnic',
  'DTSTART:20261210T120000',
  'DTEND:20261210T130000',
  'END:VEVENT',
  'END:VCALENDAR',
].join('\r\n');

async function open(dateKey = '2026-12-08', ical = false) {
  await withRecords(
    async (r, store) => {
      if (ical)
        await createSettingsService(store).update({
          icalCalendars: [{ id: 'a', url: 'https://x.example/a.ics', name: 'Family', color: '#E8590C', show: true }],
        });
      await addTask(r, 'Call plumber', { planned: '2026-12-08 11:00' });
      await addTask(r, 'Made into event', { planned: '2026-12-08 14:00', eventId: 'e9', eventCalendar: 'A' });
    },
    <EventsProvider client={client()}>
      <AgendaCard dateKey={dateKey} onOpenTask={jest.fn()} />
    </EventsProvider>,
  );
}

test('"2 events, 1 open task"', async () => {
  await open();
  expect(await screen.findByText('2 events, 1 open task')).toBeTruthy();
});

test('all-day events are listed first; timed events and timed tasks are on the timeline', async () => {
  await open();
  await screen.findByText('2 events, 1 open task');
  expect(within(screen.getByTestId('agenda-all-day')).getByText('Conference')).toBeTruthy();
  const timeline = within(screen.getByTestId('agenda-timeline'));
  expect(timeline.getByText('Dentist')).toBeTruthy();
  expect(timeline.getByText('Call plumber')).toBeTruthy();
});

test('a task with eventId is not listed', async () => {
  await open();
  await screen.findByText('2 events, 1 open task');
  expect(screen.queryByText('Made into event')).toBeNull();
});

test('the now line only on today', async () => {
  await open();
  await screen.findByText('2 events, 1 open task');
  expect(screen.getByTestId('now-line')).toBeTruthy();
});

test('another day has no now line', async () => {
  await open('2026-12-10');
  await waitFor(() => expect(screen.getByText(/events?,/)).toBeTruthy());
  expect(screen.queryByTestId('now-line')).toBeNull();
});

test('iCal events show in the agenda', async () => {
  await open('2026-12-10', true);
  expect(await screen.findByText('Picnic')).toBeTruthy();
});

test('an overdue task planned for today is Overdue, not Planned', async () => {
  await withRecords(
    async (r) => {
      await addTask(r, 'Pay the bill', { due: '2026-12-05', planned: '2026-12-08' });
      await addTask(r, 'Read', { planned: '2026-12-08' });
    },
    <AgendaCard dateKey="2026-12-08" onOpenTask={() => undefined} />,
  );
  expect(within(await screen.findByTestId('agenda-overdue')).getByText('Pay the bill')).toBeTruthy();
  expect(within(screen.getByTestId('agenda-planned')).queryByText('Pay the bill')).toBeNull();
});
