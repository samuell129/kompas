// The Health & Fitness hub (spec 8.11; plan Task 8).
import type { Href } from 'expo-router';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { clearEventCache } from '../../src/calendar/eventCache';
import { EventsProvider } from '../../src/calendar/EventsProvider';
import type { GoogleEvent } from '../../src/calendar/event';
import type { HelperClient } from '../../src/calendar/helperClient';
import { createDayService } from '../../src/days/days';
import { HealthScreen } from '../../src/fitness/HealthScreen';
import { createSettingsService } from '../../src/settings/sharedSettings';
import { withRecords } from '../tasks/fixtures';

beforeEach(() => {
  jest.useFakeTimers({ advanceTimers: true, now: new Date(2026, 11, 14, 8, 0) });
  clearEventCache();
});
afterEach(() => jest.useRealTimers());

const EVENTS: GoogleEvent[] = [
  {
    id: 'g',
    calendarId: 'P',
    summary: 'Gym with Petr',
    start: { dateTime: '2026-12-16T18:00:00+01:00' },
    end: { dateTime: '2026-12-16T19:00:00+01:00' },
  },
  {
    id: 'p',
    calendarId: 'P',
    summary: 'Porada',
    start: { dateTime: '2026-12-15T09:00:00+01:00' },
    end: { dateTime: '2026-12-15T10:00:00+01:00' },
  },
];
const client = (events = EVENTS): HelperClient =>
  ({
    calendars: jest.fn(async () => [{ id: 'P', name: 'Home', color: '#111111', primary: true }]),
    events: jest.fn(async () => events),
    ical: jest.fn(async () => ''),
  }) as unknown as HelperClient;

async function open(events = EVENTS, onOpen: (href: Href) => void = () => undefined) {
  return withRecords(
    async (_r, store) => {
      await createSettingsService(store).update({ calendars: [{ id: 'P', show: true, area: 'personal' }] });
      const days = createDayService(store);
      for (const d of ['2026-12-01', '2026-12-11', '2026-12-12', '2026-12-13']) await days.update(d, () => ({ 'habit-workout': true }));
      await days.update('2026-12-10', () => ({ weight: 84 }));
    },
    <EventsProvider client={client(events)}>
      <HealthScreen onOpen={onOpen} />
    </EventsProvider>,
  );
}

test('the subtitle counts the week’s workouts from the day files; the card has the month and the streak', async () => {
  await open();
  expect(await screen.findByText(/workouts? this week/)).toBeTruthy();
  expect(screen.getByLabelText('this month: 4')).toBeTruthy();
  expect(screen.getByLabelText('day streak: 3')).toBeTruthy();
});

test("tapping today's ring ticks the Work out habit on that day", async () => {
  const { store } = await open();
  await fireEvent.press(screen.getByTestId('workout-ring-2026-12-14'));
  await act(async () => jest.advanceTimersByTimeAsync(500));
  expect((await createDayService(store).get('2026-12-14'))!.fields['habit-workout']).toBe(true);
});

test("the Weight card's Today field writes the day's weight", async () => {
  const { store } = await open();
  expect(screen.getByLabelText('Weight, latest: 84 kg')).toBeTruthy();
  const input = screen.getByLabelText('Weight today');
  await fireEvent.changeText(input, '82,5');
  await fireEvent(input, 'blur');
  await act(async () => jest.advanceTimersByTimeAsync(500));
  expect((await createDayService(store).get('2026-12-14'))!.fields.weight).toBe(82.5);
});

test('Next 30 days lists training events only', async () => {
  await open();
  expect(await screen.findByText('Gym with Petr')).toBeTruthy();
  expect(screen.queryByText('Porada')).toBeNull();
});

// Same look as Personal's Next 7 days (owner, 2026-12-16): tinted rows with a colour bar, the day and
// time on the right, a count in the header, and "+N more in the calendar" past five.
test('Next 30 days: one row per event with its day and time on the right, and a count', async () => {
  await open();
  const card = within(await screen.findByTestId('health-events'));
  await waitFor(() => expect(card.getByText('Gym with Petr')).toBeTruthy());
  expect(card.getByText('Wed 16 Dec, 18:00')).toBeTruthy();
  expect(screen.getByLabelText('1 training event')).toBeTruthy();
});

test('Next 30 days shows five and links the rest to the calendar', async () => {
  const gyms: GoogleEvent[] = Array.from({ length: 7 }, (_, i) => ({
    id: `g${i}`,
    calendarId: 'P',
    summary: `Gym ${i + 1}`,
    start: { dateTime: `2026-12-${String(15 + i)}T18:00:00+01:00` },
    end: { dateTime: `2026-12-${String(15 + i)}T19:00:00+01:00` },
  }));
  const onOpen = jest.fn();
  await open(gyms, onOpen);
  const card = within(await screen.findByTestId('health-events'));
  await waitFor(() => expect(card.getByText('Gym 5')).toBeTruthy());
  expect(card.queryByText('Gym 6')).toBeNull();
  await fireEvent.press(card.getByText('+2 more in the calendar'));
  expect(onOpen).toHaveBeenCalledWith('/calendar');
});

test('Sleep and Steps with no entries show no "–" tiles, only the Today field and a line saying what comes', async () => {
  await open();
  expect(screen.getByLabelText('Weight, latest: 84 kg')).toBeTruthy(); // one entry is enough for numbers
  expect(screen.queryByLabelText(/^Sleep, latest/)).toBeNull();
  expect(screen.queryByLabelText(/^Steps, latest/)).toBeNull();
  expect(screen.getAllByText('Your average and the last 14 days show here after the first entry.')).toHaveLength(2);
  expect(screen.getByLabelText('Sleep today')).toBeTruthy();
});

test('the routines are in the Fitness section, not on this page', async () => {
  await open();
  await screen.findByText('Recent workouts');
  expect(screen.queryByText('Routines')).toBeNull();
});

test('the sections are lines with their count, and open', async () => {
  const opened: Href[] = [];
  await open(EVENTS, (h) => opened.push(h));
  expect(screen.getByRole('button', { name: 'Supplements, Empty' })).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Fitness, Empty' }));
  expect(opened).toEqual(['/section/fitness']);
});

test('Health & Fitness has a Home button under its title', async () => {
  await open();
  expect(screen.getByRole('button', { name: 'Home' })).toBeTruthy();
});

test('Weight: a line with its scale, read day by day; a day without an entry is a dotted gap', async () => {
  await withRecords(
    async (_r, store) => {
      const days = createDayService(store);
      for (const [d, weight] of Object.entries({ '2026-12-09': 84, '2026-12-10': 83.4, '2026-12-13': 82.9, '2026-12-14': 82.6 }))
        await days.update(d, () => ({ weight }));
    },
    <EventsProvider client={client()}>
      <HealthScreen onOpen={() => undefined} />
    </EventsProvider>,
  );
  const line = await screen.findByLabelText('Weight, last 14 days');
  await fireEvent(line.children[0] as never, 'layout', { nativeEvent: { layout: { width: 300, height: 112 } } });
  expect(within(line).getAllByTestId('trend-run')).toHaveLength(2);
  expect(within(line).getAllByTestId('trend-gap')).toHaveLength(1);
  expect(within(line).getByText('1 Dec')).toBeTruthy();
  expect(within(line).getByText('83')).toBeTruthy();
  expect(screen.getByLabelText('Weight, latest: 82,6 kg')).toBeTruthy();
});
