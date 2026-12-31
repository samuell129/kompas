// The phone week (owner's mockup 2026-12-14): a card per day with "Today" or the weekday and the date,
// all-day and multi-day events as tinted banners ("All day", "From 20:00", "Until 10:00"), timed events
// as the day panel's rows (time and length, strip, title, place, area), "Nothing planned." on an empty day.
import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { CalendarScreen } from '../../src/calendar/CalendarScreen';
import { clearEventCache } from '../../src/calendar/eventCache';
import { EventsProvider } from '../../src/calendar/EventsProvider';
import type { HelperClient } from '../../src/calendar/helperClient';
import type { GoogleEvent } from '../../src/calendar/event';
import { bannerLabel } from '../../src/calendar/WeekView';
import type { DayItem } from '../../src/calendar/layout';
import { withRecords } from '../tasks/fixtures';

jest.mock('expo-router', () => ({ useRouter: () => ({ navigate: jest.fn(), push: jest.fn() }), useFocusEffect: () => undefined }));
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 390, height: 844, scale: 3, fontScale: 1 }),
}));

beforeEach(() => {
  jest.useFakeTimers({ advanceTimers: true, now: new Date(2026, 11, 8, 12, 0) });
  clearEventCache();
});
afterEach(() => jest.useRealTimers());

const item = (time: string | null, end?: string): DayItem => ({ kind: 'event', id: 'x', title: 'Gerlachov', time, end });

test('a banner says All day, From its start on the first day, Until its end on the last', () => {
  expect(bannerLabel(item(null))).toBe('All day');
  expect(bannerLabel(item('20:00', '24:00'))).toBe('From 20:00');
  expect(bannerLabel(item('00:00', '24:00'))).toBe('All day');
  expect(bannerLabel(item('00:00', '10:00'))).toBe('Until 10:00');
});

const EVENTS: GoogleEvent[] = [
  {
    id: 'e1',
    calendarId: 'A',
    summary: 'Dentist',
    location: 'Brno',
    start: { dateTime: '2026-12-10T09:00:00+01:00' },
    end: { dateTime: '2026-12-10T10:00:00+01:00' },
  },
  { id: 'e3', calendarId: 'A', summary: 'Trip', start: { date: '2026-12-11' }, end: { date: '2026-12-13' } },
  {
    id: 'e4',
    calendarId: 'A',
    summary: 'Gerlachov',
    start: { dateTime: '2026-12-12T20:00:00+01:00' },
    end: { dateTime: '2026-12-13T10:00:00+01:00' },
  },
];

const client = (): HelperClient =>
  ({
    calendars: jest.fn(async () => [{ id: 'A', name: 'Mine', color: '#34C759', primary: true }]),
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
    ical: jest.fn(),
    prices: jest.fn(),
    reminders: jest.fn(),
    testReminder: jest.fn(),
    setReminders: jest.fn(),
  }) as HelperClient;

async function openPhoneWeek() {
  await withRecords(
    async () => undefined,
    <EventsProvider client={client()}>
      <CalendarScreen onOpenTask={jest.fn()} onOpenEvent={jest.fn()} onNewEvent={jest.fn()} />
    </EventsProvider>,
  );
  await waitFor(() => expect(screen.getByText('3 events this month')).toBeTruthy());
  await fireEvent.press(screen.getByRole('radio', { name: 'Week' }));
}

test('each day card names the day: Today for today, else the weekday, with the date', async () => {
  await openPhoneWeek();
  const today = within(screen.getByTestId('week-card-2026-12-08'));
  expect(today.getByText('Today')).toBeTruthy();
  expect(today.getByText('8 Dec')).toBeTruthy();
  const thu = within(screen.getByTestId('week-card-2026-12-10'));
  expect(thu.getByText('Thursday')).toBeTruthy();
  expect(thu.getByText('10 Dec')).toBeTruthy();
});

test('an empty day says Nothing planned.', async () => {
  await openPhoneWeek();
  expect(within(screen.getByTestId('week-card-2026-12-09')).getByText('Nothing planned.')).toBeTruthy();
});

test('timed events show time, length, title and place; all-day and multi-day ones are banners', async () => {
  await openPhoneWeek();
  const thu = within(screen.getByTestId('week-card-2026-12-10'));
  expect(thu.getByText('09:00')).toBeTruthy();
  expect(thu.getByText('1 h')).toBeTruthy();
  expect(thu.getByText('Dentist')).toBeTruthy();
  expect(thu.getByText('Brno')).toBeTruthy();
  expect(within(screen.getByTestId('week-card-2026-12-11')).getByText('All day')).toBeTruthy();
  const sat = within(screen.getByTestId('week-card-2026-12-12'));
  expect(sat.getByText('From 20:00')).toBeTruthy();
  expect(within(screen.getByTestId('week-card-2026-12-13')).getByText('Until 10:00')).toBeTruthy();
});
