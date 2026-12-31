import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { CalendarScreen } from '../../src/calendar/CalendarScreen';
import { clearEventCache } from '../../src/calendar/eventCache';
import { EventsProvider } from '../../src/calendar/EventsProvider';
import type { HelperClient } from '../../src/calendar/helperClient';
import type { CalEvent, GoogleEvent } from '../../src/calendar/event';
import { WeekView, weekLabel } from '../../src/calendar/WeekView';
import { dayItems } from '../../src/calendar/layout';
import { weekDays } from '../../src/days/dates';
import { addTask, withRecords } from '../tasks/fixtures';

jest.mock('expo-router', () => ({ useRouter: () => ({ navigate: jest.fn(), push: jest.fn() }), useFocusEffect: () => undefined }));
let mockWidth = 1200;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockWidth, height: 900, scale: 1, fontScale: 1 }),
}));

beforeEach(() => {
  jest.useFakeTimers({ advanceTimers: true, now: new Date(2026, 11, 8, 12, 0) });
  clearEventCache();
  mockWidth = 1200;
});
afterEach(() => jest.useRealTimers());

const EVENTS: GoogleEvent[] = [
  {
    id: 'e1',
    calendarId: 'A',
    summary: 'Dentist',
    start: { dateTime: '2026-12-10T09:00:00+01:00' },
    end: { dateTime: '2026-12-10T10:00:00+01:00' },
  },
  {
    id: 'e2',
    calendarId: 'A',
    summary: 'Call',
    start: { dateTime: '2026-12-10T09:30:00+01:00' },
    end: { dateTime: '2026-12-10T10:30:00+01:00' },
  },
  { id: 'e3', calendarId: 'A', summary: 'Trip', start: { date: '2026-12-11' }, end: { date: '2026-12-13' } },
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
    ical: jest.fn(),
    prices: jest.fn(),
    reminders: jest.fn(),
    testReminder: jest.fn(),
    setReminders: jest.fn(),
  }) as HelperClient;

const nav = { onOpenTask: jest.fn(), onOpenEvent: jest.fn(), onNewEvent: jest.fn() };

async function openWeek() {
  await withRecords(
    async (r) => {
      await addTask(r, 'Call plumber', { planned: '2026-12-09 11:00' });
    },
    <EventsProvider client={client()}>
      <CalendarScreen {...nav} />
    </EventsProvider>,
  );
  await waitFor(() => expect(screen.getByText('3 events this month')).toBeTruthy());
  await fireEvent.press(screen.getByRole('radio', { name: 'Week' }));
}

test('week header: "Week 50" over "7 Dec – 13 Dec, N events, N tasks", Previous/Next move one week', async () => {
  await openWeek();
  expect(screen.getByText('Week 50')).toBeTruthy();
  expect(screen.getByText(/^7 Dec – 13 Dec, \d+ events?, \d+ tasks?$/)).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
  expect(await screen.findByText('Week 51')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Previous' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Previous' }));
  expect(await screen.findByText('Week 49')).toBeTruthy();
  expect(screen.getByText(/^30 Nov – 6 Dec, /)).toBeTruthy();
});

test('week labels across a year end', () => {
  expect(weekLabel(weekDays('2026-12-30'))).toBe('Week 53, 28 Dec 2026 – 3 Jan 2027');
});

test('wide: an hour grid 07:00–21:00 with seven day columns and an all-day row', async () => {
  await openWeek();
  const grid = within(screen.getByTestId('week-grid'));
  expect(grid.getByText('07:00')).toBeTruthy();
  expect(grid.getByText('21:00')).toBeTruthy();
  expect(grid.queryByText('06:00')).toBeNull();
  for (const d of weekDays('2026-12-08')) expect(grid.getByTestId(`week-col-${d}`)).toBeTruthy();
  expect(within(screen.getByTestId('all-day-row')).getByTestId('bar-e3')).toBeTruthy();
  expect(within(grid.getByTestId('week-col-2026-12-09')).getByText('Call plumber')).toBeTruthy();
});

test('two overlapping events sit side by side', async () => {
  await openWeek();
  const col = within(screen.getByTestId('week-col-2026-12-10'));
  const widthOf = (name: string) => {
    const style = [col.getByRole('button', { name: new RegExp(`^${name},`) }).props.style].flat(Infinity);
    return Object.assign({}, ...style).width;
  };
  expect(widthOf('Dentist')).toBe('50%');
  expect(widthOf('Call')).toBe('50%');
});

test('the now line is on today only', async () => {
  await openWeek();
  expect(within(screen.getByTestId('week-col-2026-12-08')).getByTestId('now-line')).toBeTruthy();
  expect(within(screen.getByTestId('week-grid')).getAllByTestId('now-line')).toHaveLength(1); // the day panel beside has its own
});

test('narrow: a strip of seven days and a card per day', async () => {
  mockWidth = 390;
  await openWeek();
  expect(screen.queryByTestId('week-grid')).toBeNull();
  for (const d of weekDays('2026-12-08')) {
    expect(screen.getByTestId(`strip-${d}`)).toBeTruthy();
    expect(screen.getByTestId(`week-card-${d}`)).toBeTruthy();
  }
  expect(within(screen.getByTestId('week-card-2026-12-10')).getByText('Dentist')).toBeTruthy();
});

test('pressing a day in the strip scrolls to its card', async () => {
  const days = weekDays('2026-12-08');
  const events: CalEvent[] = [];
  const onReveal = jest.fn();
  // Today's habit ring reads the shared settings, so the week needs the notes the app always has.
  await withRecords(
    async () => undefined,
    <WeekView
      days={days}
      today="2026-12-08"
      now={new Date(2026, 11, 8, 12, 0)}
      wide={false}
      events={events}
      itemsOf={(d) => dayItems(d, events, [], { tasks: true, events: true, areaOf: () => undefined })}
      onOpen={jest.fn()}
      onPressDay={jest.fn()}
      onReveal={onReveal}
    />,
  );
  await fireEvent(screen.getByTestId('week-card-2026-12-11'), 'layout', {
    nativeEvent: { layout: { x: 0, y: 420, width: 300, height: 80 } },
  });
  await fireEvent.press(screen.getByTestId('strip-2026-12-11'));
  expect(onReveal).toHaveBeenCalledWith(420);
});
