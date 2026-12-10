import { screen, waitFor, within } from '@testing-library/react-native';
import { clearEventCache } from '../../src/calendar/eventCache';
import { EventsProvider } from '../../src/calendar/EventsProvider';
import type { HelperClient } from '../../src/calendar/helperClient';
import type { GoogleEvent } from '../../src/calendar/event';
import { AgendaCard } from '../../src/today/cards';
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
    ical: jest.fn(),
  }) as HelperClient;

async function open(dateKey = '2026-12-08') {
  await withRecords(
    async (r) => {
      await addTask(r, 'Call plumber', { planned: '2026-12-08 11:00' });
      await addTask(r, 'Made into event', { planned: '2026-12-08 14:00', eventId: 'e9', eventCalendar: 'A' });
    },
    <EventsProvider client={client()}>
      <AgendaCard dateKey={dateKey} onOpenTask={jest.fn()} />
    </EventsProvider>,
  );
}

test('"2 events · 1 open task"', async () => {
  await open();
  expect(await screen.findByText('2 events · 1 open task')).toBeTruthy();
});

test('all-day events are listed first; timed events and timed tasks are on the timeline', async () => {
  await open();
  await screen.findByText('2 events · 1 open task');
  expect(within(screen.getByTestId('agenda-all-day')).getByText('Conference')).toBeTruthy();
  const timeline = within(screen.getByTestId('agenda-timeline'));
  expect(timeline.getByText('Dentist')).toBeTruthy();
  expect(timeline.getByText('Call plumber')).toBeTruthy();
});

test('a task with eventId is not listed', async () => {
  await open();
  await screen.findByText('2 events · 1 open task');
  expect(screen.queryByText('Made into event')).toBeNull();
});

test('the now line only on today', async () => {
  await open();
  await screen.findByText('2 events · 1 open task');
  expect(screen.getByTestId('now-line')).toBeTruthy();
});

test('another day has no now line', async () => {
  await open('2026-12-10');
  await waitFor(() => expect(screen.getByText(/events? ·/)).toBeTruthy());
  expect(screen.queryByTestId('now-line')).toBeNull();
});
