import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { createMemoryStore } from '../../src/store';
import { createNotesService } from '../../src/notes/notesService';
import { NotesProvider } from '../../src/notes/NotesContext';
import { createDayService } from '../../src/days/days';
import { createSettingsService, DEFAULT_SETTINGS } from '../../src/settings/sharedSettings';
import { HabitsScreen } from '../../src/habits/HabitsScreen';

async function setup(prepare?: (store: ReturnType<typeof createMemoryStore>) => Promise<void>) {
  const store = createMemoryStore();
  await prepare?.(store);
  await render(
    <NotesProvider value={{ store, service: createNotesService(store, 'pc') }}>
      <HabitsScreen onOpenDay={() => undefined} />
    </NotesProvider>,
  );
  return { store, days: createDayService(store) };
}

beforeEach(() => jest.useFakeTimers({ advanceTimers: true, now: new Date(2026, 11, 8, 9, 0) })); // Tuesday
afterEach(() => jest.useRealTimers());

test('the Last 7 days grid ticks a past day and shows no future one', async () => {
  const { days } = await setup();
  expect(screen.getByText('Last 7 days')).toBeTruthy();
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Bible, Monday 7 December' }));
  await waitFor(async () => expect((await days.get('2026-12-07'))?.fields).toEqual({ 'habit-bible': true }));
  expect(screen.getByRole('checkbox', { name: 'Bible, Wednesday 2 December' })).toBeTruthy();
  expect(screen.queryByRole('checkbox', { name: 'Bible, Wednesday 9 December' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Next week' }).props.accessibilityState).toMatchObject({ disabled: true });
});

test("a retired habit's past tick shows in the Week grid", async () => {
  await setup(async (store) => {
    const habits = DEFAULT_SETTINGS.habits.map((h) => (h.id === 'selfcare' ? { ...h, retired: true } : h));
    await createSettingsService(store).update({ habits });
    await createDayService(store).update('2026-12-07', (f) => ({ ...f, 'habit-selfcare': true }));
  });
  await waitFor(() =>
    expect(screen.getByRole('checkbox', { name: 'Selfcare, Monday 7 December' }).props.accessibilityState).toMatchObject({
      checked: true,
    }),
  );
  expect(screen.queryByRole('checkbox', { name: 'Selfcare, Tuesday 8 December' })).toBeTruthy();
});

test('a retired habit without ticks this week has no row', async () => {
  await setup(async (store) => {
    const habits = DEFAULT_SETTINGS.habits.map((h) => (h.id === 'selfcare' ? { ...h, retired: true } : h));
    await createSettingsService(store).update({ habits });
  });
  // Selfcare shows while the settings load (defaults), then leaves once its retirement is read.
  await waitFor(() => expect(screen.queryByRole('checkbox', { name: 'Selfcare, Monday 7 December' })).toBeNull());
  expect(screen.getByRole('checkbox', { name: 'Bible, Monday 7 December' })).toBeTruthy();
});

test('‹ moves the week back a week', async () => {
  await setup();
  await fireEvent.press(screen.getByRole('button', { name: 'Previous week' }));
  expect(screen.getByRole('checkbox', { name: 'Bible, Monday 30 November' })).toBeTruthy();
});

test('left open overnight Sunday → Monday, the Last 7 days card moves on a day', async () => {
  jest.setSystemTime(new Date(2026, 11, 13, 23, 59, 30)); // Sunday
  await setup();
  expect(screen.getByRole('checkbox', { name: 'Bible, Sunday 13 December' })).toBeTruthy();
  await jest.advanceTimersByTimeAsync(60_000);
  await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Bible, Monday 14 December' })).toBeTruthy());
  expect(screen.getByText('Last 7 days')).toBeTruthy();
  expect(screen.getByText('December')).toBeTruthy();
});

test('a habit added today lowers no earlier day, and its own counts start today', async () => {
  await setup(async (store) => {
    const read = { id: 'read', name: 'Read', icon: '⭐', color: '#123456', from: '2026-12-08' };
    await createSettingsService(store).update({ habits: [...DEFAULT_SETTINGS.habits, read] });
    const all = Object.fromEntries(DEFAULT_SETTINGS.habits.map((h) => [`habit-${h.id}`, true]));
    await createDayService(store).update('2026-12-07', () => all);
    await createDayService(store).update('2026-12-08', () => ({ ...all, 'habit-read': true }));
  });
  await screen.findByText('1/1'); // Read in the last 7 days
  expect(screen.getAllByRole('button', { name: 'Monday 7 December: 7 of 7' })).toHaveLength(2); // week and month
  expect(screen.getAllByRole('button', { name: 'Tuesday 8 December: 8 of 8' })).toHaveLength(2);
  expect(screen.getByRole('button', { name: 'Monday 7 December: 100%' })).toBeTruthy(); // six months
  expect(within(screen.getByTestId('habits-half')).getByText('100 %')).toBeTruthy(); // Read's share of its own days
  // The week before it was added has nothing to count for it.
  await fireEvent.press(screen.getByRole('button', { name: 'Previous week' }));
  expect(screen.queryByText('0/0')).toBeNull();
});

test('the heat map ends today, steps back half a year, and says how many days have an entry', async () => {
  await setup(async (store) => {
    await createDayService(store).update('2026-12-07', () => ({ 'habit-bible': true }));
  });
  const half = within(screen.getByTestId('habits-half'));
  expect(await half.findByText('1 day with an entry')).toBeTruthy();
  expect(half.queryByRole('button', { name: /^Wednesday 9 December/ })).toBeNull(); // no future day
  expect(half.getByRole('button', { name: 'Next 6 months' }).props.accessibilityState).toMatchObject({ disabled: true });
  await fireEvent.press(half.getByRole('button', { name: 'Previous 6 months' }));
  expect(half.getByText('Dec 2025 – Jun 2026')).toBeTruthy();
});
