import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { clearEventCache } from '../../src/calendar/eventCache';
import { EventsProvider } from '../../src/calendar/EventsProvider';
import type { HelperClient } from '../../src/calendar/helperClient';
import type { GoogleEvent } from '../../src/calendar/event';
import { createDayService } from '../../src/days/days';
import { parseNote } from '../../src/model/note';
import { createReviewService } from '../../src/reviews/reviews';
import { ReviewScreen } from '../../src/reviews/ReviewScreen';
import { addTask, withRecords, type MemoryStore, type Records } from '../tasks/fixtures';

beforeEach(() => {
  jest.useFakeTimers({ advanceTimers: true, now: new Date(2026, 11, 13, 12, 0) });
  clearEventCache();
});
afterEach(() => jest.useRealTimers());

const onOpen = jest.fn();
const ticks = (ids: string[]) => Object.fromEntries(ids.map((id) => [`habit-${id}`, true]));
const EVENTS: GoogleEvent[] = [
  {
    id: 'e1',
    calendarId: 'A',
    summary: 'Dentist',
    start: { dateTime: '2026-12-10T09:00:00+01:00' },
    end: { dateTime: '2026-12-10T10:00:00+01:00' },
  },
  { id: 'e2', calendarId: 'A', summary: 'Trip', start: { date: '2026-11-14' }, end: { date: '2026-11-17' } },
];
const client = (): HelperClient =>
  ({
    calendars: jest.fn(async () => [{ id: 'A', name: 'Mine', color: '#111111', primary: true }]),
    events: jest.fn(async () => EVENTS),
    ical: jest.fn(async () => ''),
  }) as unknown as HelperClient;

async function seed(r: Records, store: MemoryStore) {
  const days = createDayService(store);
  await days.update('2026-12-07', () => ticks(['workout'])); // 14 %
  await days.update('2026-12-08', () => ticks(['workout', 'bible', 'journal', 'vitamins', 'learn', 'selfcare', 'family'])); // 100 %
  await days.update('2026-11-03', () => ticks(['workout', 'bible'])); // 29 %
  await days.update('2026-09-30', () => ticks(['workout'])); // Q3
  await createReviewService(store).update('2026-W50', (f) => ({ ...f, wentWell: 'Good week' }));
  await createReviewService(store).update('2026-W49', (f) => ({ ...f, wentWell: '   ' }));
  await addTask(r, 'Paint walls', { status: 'done', completed: '2026-12-09' });
  await addTask(r, 'Fix bike', { status: 'done', completed: '2026-10-01' });
  await addTask(r, 'Summer chore', { status: 'done', completed: '2026-09-30' });
  await addTask(r, 'Buy tiles', { due: '2026-12-20' });
  await r.create('projects', 'project', 'Kitchen', { name: 'Kitchen', status: 'done', finished: '2026-11-20' });
  await r.create('projects', 'project', 'Garage', { name: 'Garage', status: 'done', finished: '2026-08-01' });
  await r.create('projects', 'project', 'Old one', { name: 'Old one', status: 'done' }); // finished before the date was kept
  await r.create('goals', 'goal', 'Run', { name: 'Run', year: 2026, status: 'done', achieved: '2026-11-02' });
  await r.create('goals', 'goal', 'Read', { name: 'Read', year: 2026, quarter: '2026-Q4', status: 'active', progress: 30 });
  await r.create('goals', 'goal', 'Swim', { name: 'Swim', year: 2026, quarter: '2026-Q3', status: 'active' });
}
const open = (key: string, withEvents = false) =>
  withRecords(
    seed,
    withEvents ? (
      <EventsProvider client={client()}>
        <ReviewScreen periodKey={key} onOpen={onOpen} onBack={jest.fn()} />
      </EventsProvider>
    ) : (
      <ReviewScreen periodKey={key} onOpen={onOpen} onBack={jest.fn()} />
    ),
  );
const number = (label: string) => screen.getByTestId(`number-${label}`);

test('month: a day with no file shows –; weeks list marks the written week', async () => {
  await open('2026-12');
  expect(await screen.findByText('December 2026')).toBeTruthy();
  expect(screen.getByLabelText('Monday 7 December: 14 %')).toBeTruthy();
  expect(screen.getByLabelText('Wednesday 9 December: no day file')).toBeTruthy();
  expect(screen.getByLabelText('57 % done')).toBeTruthy(); // (14 + 100) / 2
  expect(within(screen.getByTestId('week-row-2026-W50')).getByText('review written')).toBeTruthy();
  expect(within(screen.getByTestId('week-row-2026-W49')).queryByText('review written')).toBeNull();
  await fireEvent.press(within(screen.getByTestId('week-row-2026-W50')).getByRole('button'));
  expect(onOpen).toHaveBeenLastCalledWith('/review/2026-W50');
});

test('month: Highlights and Cíle na další měsíc save to reviews/2026-12.md', async () => {
  const { store } = await open('2026-12');
  await fireEvent.changeText(await screen.findByLabelText('Highlights'), 'Kitchen done');
  expect(screen.getByText('Lekce')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Add goal' }));
  await fireEvent.changeText(screen.getByLabelText('Add to Cíle na další měsíc'), 'Ski trip');
  await fireEvent(screen.getByLabelText('Add to Cíle na další měsíc'), 'submitEditing');
  await screen.findByRole('checkbox', { name: 'Ski trip' });
  await waitFor(async () => {
    const r = (await store.getAll()).find((x) => !x.deleted && x.path === 'reviews/2026-12.md');
    expect(parseNote(r!.content).extra).toMatchObject({ highlights: 'Kitchen done' });
  });
});

test('quarter: In numbers counts tasks completed and projects finished inside Q4 only', async () => {
  await open('2026-Q4');
  expect(await screen.findByText('Q4 2026')).toBeTruthy();
  expect(within(number('Days started')).getByText('3')).toBeTruthy();
  expect(within(number('Tasks done')).getByText('2')).toBeTruthy(); // Paint walls, Fix bike
  expect(within(number('Projects finished')).getByText('2')).toBeTruthy(); // Kitchen, and Old one by the day it was last changed (8 Dec)
  expect(within(number('Goals achieved')).getByText('1')).toBeTruthy();
  expect(within(number('Habits')).getByText('48 %')).toBeTruthy(); // (14 + 100 + 29) / 3
  expect(screen.getByText('Wins')).toBeTruthy();
  expect(screen.getByText('Fokus')).toBeTruthy();
  expect(screen.getByLabelText('October: –')).toBeTruthy();
  expect(screen.getByLabelText('December: 57 %')).toBeTruthy();
});

test('year: Events is left out (no "–") while a month is still loading or the calendar is not live', async () => {
  await open('2026');
  expect(await screen.findByText('2026')).toBeTruthy();
  expect(screen.queryByTestId('number-Events')).toBeNull();
});

test('quarter: events are counted once every month has loaded', async () => {
  await open('2026-Q4', true);
  await waitFor(() => expect(within(number('Events')).getByText('2')).toBeTruthy());
});

test('quarter: Goals lists the whole-year and Q4 goals, not Q3', async () => {
  await open('2026-Q4');
  const goals = within(await screen.findByTestId('review-goals'));
  expect(goals.getByText('Run')).toBeTruthy();
  expect(goals.getByText('Read')).toBeTruthy();
  expect(goals.queryByText('Swim')).toBeNull();
});
