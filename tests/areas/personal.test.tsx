import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { PersonalScreen } from '../../src/areas/PersonalScreen';
import { clearEventCache } from '../../src/calendar/eventCache';
import { EventsProvider } from '../../src/calendar/EventsProvider';
import type { GoogleEvent } from '../../src/calendar/event';
import type { HelperClient } from '../../src/calendar/helperClient';
import { createDayService } from '../../src/days/days';
import { createSettingsService } from '../../src/settings/sharedSettings';
import { addTask, fieldsOf, withRecords } from '../tasks/fixtures';

beforeEach(() => {
  jest.useFakeTimers({ advanceTimers: true, now: new Date(2026, 11, 13, 8, 0) });
  clearEventCache();
});
afterEach(() => jest.useRealTimers());

const onOpen = jest.fn();
const EVENTS: GoogleEvent[] = [
  {
    id: 'e1',
    calendarId: 'P',
    summary: 'Family lunch',
    start: { dateTime: '2026-12-14T12:00:00+01:00' },
    end: { dateTime: '2026-12-14T13:00:00+01:00' },
  },
  {
    id: 'e2',
    calendarId: 'W',
    summary: 'Standup',
    start: { dateTime: '2026-12-14T09:00:00+01:00' },
    end: { dateTime: '2026-12-14T09:30:00+01:00' },
  },
  {
    id: 'e3',
    calendarId: 'F',
    summary: 'Kids swimming',
    start: { dateTime: '2026-12-15T17:00:00+01:00' },
    end: { dateTime: '2026-12-15T18:00:00+01:00' },
  },
];
const client = (): HelperClient =>
  ({
    calendars: jest.fn(async () => [
      { id: 'P', name: 'Home', color: '#111111', primary: true },
      { id: 'W', name: 'Job', color: '#222222', primary: false },
      { id: 'F', name: 'Family', color: '#333333', primary: false },
    ]),
    events: jest.fn(async () => EVENTS),
    ical: jest.fn(async () => ''),
  }) as unknown as HelperClient;

async function open(withEvents = false) {
  const ui = <PersonalScreen onOpen={onOpen} />;
  return withRecords(
    async (r, store) => {
      await createSettingsService(store).update({
        calendars: [
          { id: 'P', show: true, area: 'personal' },
          { id: 'W', show: true, area: 'work' },
          { id: 'F', show: true, area: 'family' },
        ],
      });
      const days = createDayService(store);
      for (const d of ['2026-12-10', '2026-12-11', '2026-12-12']) await days.update(d, () => ({ 'habit-workout': true }));
      await days.update('2026-12-01', () => ({ 'habit-workout': true, 'habit-bible': true }));
      await addTask(r, 'Call plumber', { area: 'personal', due: '2026-12-10' }); // overdue
      await addTask(r, 'Buy tiles', { area: 'personal', due: '2026-12-13' });
      await addTask(r, 'Paint walls', { area: 'personal', due: '2026-12-17' });
      await addTask(r, 'Send invoice', { area: 'work', due: '2026-12-10' });
      await r.create('projects', 'project', 'Garden', { name: 'Garden', status: 'active', area: 'personal' });
      await r.create('projects', 'project', 'Website', { name: 'Website', status: 'active', area: 'work' });
      await r.create('goals', 'goal', 'Run a marathon', { name: 'Run a marathon', area: 'personal', year: 2026, status: 'active' });
      await r.create('goals', 'goal', 'Ship v2', { name: 'Ship v2', area: 'work', year: 2026, status: 'active' });
    },
    withEvents ? <EventsProvider client={client()}>{ui}</EventsProvider> : ui,
  );
}

test('the facts line counts only Personal (a Work task is not counted); the stat tiles are gone', async () => {
  await open();
  expect(await screen.findByText(/^3 open tasks, 1 overdue, 1 goal, 1 project/)).toBeTruthy();
  expect(screen.queryByLabelText('Open tasks: 3')).toBeNull();
  const head = within(screen.getByTestId('page-top').parent!);
  expect(head.getByRole('button', { name: 'Daily note' })).toBeTruthy();
  expect(head.getByRole('button', { name: 'Home' })).toBeTruthy();
  expect(screen.queryByText('Send invoice')).toBeNull();
  expect(screen.queryByText('Ship v2')).toBeNull();
  expect(screen.getByText('Garden')).toBeTruthy();
});

test('the facts line ends with a 3-day streak for three started days ending yesterday', async () => {
  await open();
  expect(await screen.findByText(/, 3-day streak$/)).toBeTruthy();
});

test('Journal card: 30-day % leaves out days with no file', async () => {
  await open();
  const card = within(await screen.findByTestId('personal-journal'));
  expect(card.getByLabelText('Habits, 30 days: 18 %')).toBeTruthy(); // (14 + 14 + 14 + 29) / 4
});

test('quick link This quarter opens /review/2026-Q4; part tile Tasks opens /tasks?area=personal', async () => {
  await open();
  await fireEvent.press(await screen.findByRole('button', { name: 'This quarter' }));
  expect(onOpen).toHaveBeenLastCalledWith('/review/2026-Q4');
  await fireEvent.press(screen.getByRole('button', { name: 'Tasks' }));
  expect(onOpen).toHaveBeenLastCalledWith('/tasks?area=personal');
  await fireEvent.press(screen.getByRole('button', { name: 'Journal' }));
  expect(onOpen).toHaveBeenLastCalledWith('/journal');
});

test('New goal on the Goals card creates a Personal goal and opens it', async () => {
  const { store } = await open();
  await fireEvent.press(await screen.findByRole('button', { name: 'New goal' }));
  await fireEvent.changeText(screen.getByLabelText('Goal name'), 'Learn to swim');
  await fireEvent.press(screen.getByRole('button', { name: 'Create goal' }));
  await waitFor(() => expect(String(onOpen.mock.lastCall?.[0])).toMatch(/^\/goal\//));
  const id = String(onOpen.mock.lastCall![0]).slice('/goal/'.length);
  expect(await fieldsOf(store, id)).toMatchObject({ name: 'Learn to swim', area: 'personal', year: 2026 });
});

test('Next 7 days shows a Personal-calendar event and not a Work one', async () => {
  await open(true);
  const card = within(await screen.findByTestId('personal-events'));
  await waitFor(() => expect(card.getByText(/Family lunch/)).toBeTruthy());
  expect(card.queryByText(/Standup/)).toBeNull();
});

test('7-day rings: a day with no file shows an empty ring with nothing under it, never a "–"', async () => {
  await open();
  const card = within(await screen.findByTestId('personal-journal'));
  expect(card.queryByText('–')).toBeNull();
  expect(card.getByLabelText('Sunday 13 December: no day file')).toBeTruthy();
  expect(card.getByLabelText('Saturday 12 December: 14 %')).toBeTruthy();
});

test('Next 7 days: one row per event with its day and time on the right, as in the plugin', async () => {
  await open(true);
  const card = within(await screen.findByTestId('personal-events'));
  await waitFor(() => expect(card.getByText('Family lunch')).toBeTruthy());
  expect(card.getByText('Mon 14, 12:00')).toBeTruthy();
});

test('Next 7 days also shows Family-calendar events (owner, 2026-12-14)', async () => {
  await open(true);
  const card = within(await screen.findByTestId('personal-events'));
  await waitFor(() => expect(card.getByText('Kids swimming')).toBeTruthy());
  expect(card.getByText('Tue 15, 17:00')).toBeTruthy();
});
