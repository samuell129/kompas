import { StyleSheet, Text } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { createMemoryStore } from '../../src/store';
import { createNotesService } from '../../src/notes/notesService';
import { NotesProvider } from '../../src/notes/NotesContext';
import { createDayService } from '../../src/days/days';
import { DEFAULT_SETTINGS } from '../../src/settings/sharedSettings';
import { HabitRing } from '../../src/ui/HabitRing';
import { HabitRows } from '../../src/ui/HabitRows';
import { Card } from '../../src/ui/Card';

const KEY = '2026-12-08';

test('the ring has one arc per active habit and says "3 of 7 habits done"', async () => {
  const fields = { 'habit-bible': true, 'habit-journal': true, 'habit-learn': true };
  await render(<HabitRing habits={DEFAULT_SETTINGS.habits} day="2026-12-08" fields={fields} size={120} stroke={10} label="3/7" />);

  expect(screen.getByLabelText('3 of 7 habits done')).toBeTruthy();
  expect(screen.getAllByTestId('ring-arc')).toHaveLength(7);
  expect(screen.getByText('3/7')).toBeTruthy();
});

test('a retired habit gets no arc', async () => {
  const habits = DEFAULT_SETTINGS.habits.map((h) => (h.id === 'selfcare' ? { ...h, retired: true } : h));
  await render(<HabitRing habits={habits} day="2026-12-08" fields={null} size={120} stroke={10} />);

  expect(screen.getAllByTestId('ring-arc')).toHaveLength(6);
  expect(screen.getByLabelText('0 of 6 habits done')).toBeTruthy();
});

test("tapping a habit row ticks it in today's day file, tapping again removes the field", async () => {
  const store = createMemoryStore();
  const days = createDayService(store);
  await render(
    <NotesProvider value={{ store, service: createNotesService(store, 'pc') }}>
      <HabitRows dateKey={KEY} />
    </NotesProvider>,
  );

  const bible = screen.getByRole('checkbox', { name: /Bible/ });
  expect(bible.props.accessibilityState).toMatchObject({ checked: false });
  await fireEvent.press(bible);
  expect((await days.get(KEY))!.fields).toEqual({ 'habit-bible': true });
  expect(screen.getByRole('checkbox', { name: /Bible/ }).props.accessibilityState).toMatchObject({ checked: true });

  await fireEvent.press(screen.getByRole('checkbox', { name: /Bible/ }));
  expect((await days.get(KEY))!.fields).toEqual({});
});

test('a folded card hides its children and stays folded after a remount', async () => {
  const card = () => (
    <Card title="Habits" foldKey="test.habits">
      <Text>inside</Text>
    </Card>
  );
  const first = await render(card());
  expect(screen.getByText('inside')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Fold Habits' }));
  expect(screen.queryByText('inside')).toBeNull();
  await first.unmount();

  await render(card());
  expect(screen.queryByText('inside')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Unfold Habits' }));
  expect(screen.getByText('inside')).toBeTruthy();
});

test("Home's habit names are regular weight, not bold (owner, 18 Dec)", async () => {
  const store = createMemoryStore();
  await render(
    <NotesProvider value={{ store, service: createNotesService(store, 'pc') }}>
      <HabitRows dateKey={KEY} home />
    </NotesProvider>,
  );
  const weight = StyleSheet.flatten(screen.getByText('Bible').props.style).fontWeight;
  expect(weight === undefined || weight === '400' || weight === 'normal').toBe(true);
});
