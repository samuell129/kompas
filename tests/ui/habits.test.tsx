import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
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

test('the Week grid ticks a past day and refuses a future one', async () => {
  const { days } = await setup();
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Bible, Monday 7 December' }));
  await waitFor(async () => expect((await days.get('2026-12-07'))?.fields).toEqual({ 'habit-bible': true }));

  const future = screen.getByRole('checkbox', { name: 'Bible, Wednesday 9 December' });
  expect(future.props.accessibilityState).toMatchObject({ disabled: true });
  await fireEvent.press(future);
  await jest.advanceTimersByTimeAsync(20);
  expect(await days.get('2026-12-09')).toBeNull();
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

test('left open overnight Sunday → Monday, the Week card moves to the new week', async () => {
  jest.setSystemTime(new Date(2026, 11, 13, 23, 59, 30)); // Sunday
  await setup();
  expect(screen.getByRole('checkbox', { name: 'Bible, Sunday 13 December' })).toBeTruthy();
  await jest.advanceTimersByTimeAsync(60_000);
  await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Bible, Monday 14 December' })).toBeTruthy());
  expect(screen.getByText('This week')).toBeTruthy();
  expect(screen.getByText('December 2026')).toBeTruthy();
});
