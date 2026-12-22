// Home's Today card and its habits table (A3 Gallery, step 4).
import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { clearEventCache } from '../../src/calendar/eventCache';
import { EventsProvider } from '../../src/calendar/EventsProvider';
import type { HelperClient } from '../../src/calendar/helperClient';
import { splitFrontmatter } from '../../src/model/note';
import { HabitsHomeCard } from '../../src/home/HabitsHomeCard';
import { TodayCard, useToday } from '../../src/home/TodayCard';
import { createDayService } from '../../src/days/days';
import { addTask, withRecords } from '../tasks/fixtures';

const NOW = new Date(2026, 11, 8, 13, 10);
const KEY = '2026-12-08';
beforeEach(() => {
  clearEventCache();
  jest.useFakeTimers({ advanceTimers: true, now: NOW });
});
afterEach(() => jest.useRealTimers());

const onOpen = jest.fn();
let empty: boolean | undefined;
function Today() {
  const today = useToday(NOW);
  empty = today.empty;
  return <TodayCard now={NOW} today={today} onOpen={onOpen} />;
}
const client = (events: object[]) =>
  ({
    calendars: async () => [{ id: 'A', name: 'Mine', color: '#111111', primary: true }],
    events: async () => events,
    ical: async () => [],
    verse: async () => null,
  }) as unknown as HelperClient;

test('overdue tasks come first, then the ones for today; done and later ones stay out', async () => {
  await withRecords(async (r) => {
    await addTask(r, 'Order flour', { due: KEY });
    await addTask(r, 'Call the shop', { planned: KEY });
    await addTask(r, 'Pay the water bill', { due: '2026-12-06' });
    await addTask(r, 'Later one', { due: '2026-12-20' });
    await addTask(r, 'Finished one', { due: KEY, status: 'done' });
  }, <Today />);
  await screen.findByText('Pay the water bill');
  const names = screen.getAllByRole('checkbox').map((x) => x.props.accessibilityLabel);
  expect(names[0]).toBe('Pay the water bill');
  expect(names.slice(1).sort()).toEqual(['Call the shop', 'Order flour']);
  expect(screen.getByText('1 overdue, ')).toBeTruthy();
  expect(screen.getByText(/2 for today/)).toBeTruthy();
});

test('a pile of overdue tasks shows six and says how many wait in Tasks', async () => {
  await withRecords(async (r) => {
    for (let i = 0; i < 9; i++) await addTask(r, `Late ${i}`, { due: '2026-12-01' });
  }, <Today />);
  await fireEvent.press(await screen.findByRole('button', { name: '3 more in Tasks' }));
  expect(onOpen).toHaveBeenLastCalledWith('/tasks');
  expect(screen.getAllByRole('checkbox')).toHaveLength(6);
});

test('events with the now line between the past and the next one; a tap opens the event', async () => {
  const event = (id: string, summary: string, h: number) => ({
    id,
    calendarId: 'A',
    summary,
    start: { dateTime: new Date(2026, 11, 8, h).toISOString() },
    end: { dateTime: new Date(2026, 11, 8, h + 1).toISOString() },
  });
  await withRecords(
    async () => undefined,
    <EventsProvider client={client([event('e1', 'Team check-in', 9), event('e2', 'Planning call', 14)])}>
      <Today />
    </EventsProvider>,
  );
  await screen.findByText('Planning call');
  const all = JSON.stringify(screen.toJSON());
  expect(all.indexOf('Team check-in')).toBeLessThan(all.indexOf('now-line'));
  expect(all.indexOf('now-line')).toBeLessThan(all.indexOf('Planning call'));
  await fireEvent.press(screen.getByText('Planning call'));
  expect(onOpen).toHaveBeenLastCalledWith('/event/A/e2');
});

test('nothing today: empty, so Home shows one line', async () => {
  await withRecords(async () => undefined, <Today />);
  expect(empty).toBe(true);
});

describe('habits table', () => {
  const show = () =>
    withRecords(
      async (_r, store) => {
        const days = createDayService(store);
        await days.update('2026-12-07', (f) => ({ ...f, 'habit-bible': true }));
      },
      <HabitsHomeCard todayKey={KEY} onOpen={onOpen} />,
    );

  test('a row ticks today and saves it; the dots show the days before', async () => {
    const { store } = await show();
    const row = await screen.findByRole('checkbox', { name: 'Bible' });
    const dot = (d: string) => StyleSheet.flatten(within(row).getByTestId(`habit-bible-${d}`).props.style).backgroundColor;
    await waitFor(() => expect(dot('2026-12-07')).toBeTruthy());
    expect(dot('2026-12-06')).toBeUndefined();
    await fireEvent.press(row);
    await waitFor(async () => {
      const file = (await store.getAll()).find((x) => x.path === `days/${KEY}.md`);
      expect(splitFrontmatter(file!.content)!.fields['habit-bible']).toBe(true);
    });
  });

  test('a letter opens its day and says how the day went; earlier weeks only show', async () => {
    await show();
    await fireEvent.press(await screen.findByLabelText('Monday 7 December: 1'));
    expect(onOpen).toHaveBeenLastCalledWith('/day/2026-12-07');
    expect(screen.getByLabelText('Wednesday 2 December: no day file')).toBeTruthy();
    expect(screen.queryByLabelText(/^Wednesday 9 December/)).toBeNull(); // the table ends today
    await fireEvent.press(screen.getByRole('button', { name: 'Previous week' }));
    expect(screen.getByText('25 Nov to 1 Dec')).toBeTruthy();
    expect(screen.queryByRole('checkbox')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Next week' }));
    expect(screen.getByText('Last 7 days')).toBeTruthy();
  });

  test('habit names are regular weight, not bold (owner, 18 Dec)', async () => {
    await show();
    const weight = StyleSheet.flatten((await screen.findByText('Bible')).props.style).fontWeight;
    expect(weight === undefined || weight === '400' || weight === 'normal').toBe(true);
  });
});
