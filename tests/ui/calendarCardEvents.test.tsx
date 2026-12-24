import { StyleSheet } from 'react-native';
import { screen, waitFor } from '@testing-library/react-native';
import { clearEventCache } from '../../src/calendar/eventCache';
import { EventsProvider } from '../../src/calendar/EventsProvider';
import type { HelperClient } from '../../src/calendar/helperClient';
import { CalendarCard } from '../../src/home/CalendarCard';
import { withRecords } from '../tasks/fixtures';

beforeEach(() => clearEventCache());

const client = (): HelperClient =>
  ({
    calendars: jest.fn(async () => [{ id: 'A', name: 'Mine', color: '#111111', primary: true }]),
    events: jest.fn(async () => [
      {
        id: 'e1',
        calendarId: 'A',
        summary: 'Dentist',
        start: { dateTime: '2026-12-10T09:00:00+01:00' },
        end: { dateTime: '2026-12-10T10:00:00+01:00' },
      },
    ]),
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
  }) as HelperClient;

test('a day with events has a dot and says so (Apple redesign, 24 Dec 2026)', async () => {
  await withRecords(
    async () => undefined,
    <EventsProvider client={client()}>
      <CalendarCard todayKey="2026-12-08" onOpen={jest.fn()} />
    </EventsProvider>,
  );
  await waitFor(() => expect(screen.getByLabelText('Thursday 10 December, has events')).toBeTruthy());
  expect(screen.getByTestId('home-day-2026-12-10-events')).toBeTruthy();
  expect(screen.queryByTestId('home-day-2026-12-11-events')).toBeNull();
});

test('holidays are named, but not red (red is for today and overdue)', async () => {
  await withRecords(async () => undefined, <CalendarCard todayKey="2026-12-08" onOpen={jest.fn()} />);
  expect(screen.getByLabelText('Thursday 24 December, Štědrý den')).toBeTruthy();
  const color = StyleSheet.flatten(screen.getByTestId('home-day-2026-12-24-holiday').props.style).color;
  expect(['#d70015', '#ff6961']).not.toContain(color);
});
