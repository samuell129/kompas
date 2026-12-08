import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { createMemoryStore } from '../../src/store';
import { createNotesService } from '../../src/notes/notesService';
import { NotesProvider } from '../../src/notes/NotesContext';
import { createSettingsService } from '../../src/settings/sharedSettings';
import { HabitsEditor } from '../../src/settings/HabitsEditor';
import { JournalQuestionsEditor, VitaminsEditor } from '../../src/settings/ListEditor';
import { HabitRows } from '../../src/ui/HabitRows';

async function setup(children: React.ReactNode) {
  const store = createMemoryStore();
  const settings = createSettingsService(store);
  await render(<NotesProvider value={{ store, service: createNotesService(store, 'pc') }}>{children}</NotesProvider>);
  return { settings };
}

test('renaming a habit keeps its id', async () => {
  const { settings } = await setup(<HabitsEditor />);
  const name = screen.getByLabelText('Name of Bible');
  await fireEvent.changeText(name, 'Scripture');
  await fireEvent(name, 'blur');
  await waitFor(async () => {
    const h = (await settings.get()).habits.find((x) => x.id === 'bible');
    expect(h?.name).toBe('Scripture');
  });
  expect((await settings.get()).habits.map((h) => h.id)).toEqual(['workout', 'bible', 'journal', 'vitamins', 'learn', 'selfcare', 'family']);
});

test('retiring a habit hides it from today and Restore brings it back', async () => {
  const { settings } = await setup(
    <>
      <HabitsEditor />
      <HabitRows dateKey="2026-12-08" />
    </>,
  );
  expect(screen.getByRole('checkbox', { name: 'Bible' })).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Retire Bible' }));
  await waitFor(() => expect(screen.queryByRole('checkbox', { name: 'Bible' })).toBeNull());
  expect((await settings.get()).habits.find((h) => h.id === 'bible')?.retired).toBe(true);

  await fireEvent.press(screen.getByRole('button', { name: 'Retired (1)' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Restore Bible' }));
  await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Bible' })).toBeTruthy());
});

test('adding "Read" twice gives ids read and read-2', async () => {
  const { settings } = await setup(<HabitsEditor />);
  for (let i = 0; i < 2; i++) {
    await fireEvent.changeText(screen.getByLabelText('New habit'), 'Read');
    await fireEvent.press(screen.getByRole('button', { name: 'Add habit' }));
    await waitFor(async () => expect((await settings.get()).habits).toHaveLength(8 + i));
  }
  expect((await settings.get()).habits.slice(-2).map((h) => [h.id, h.name])).toEqual([
    ['read', 'Read'],
    ['read-2', 'Read'],
  ]);
});

test('moving a habit down swaps it with the next one', async () => {
  const { settings } = await setup(<HabitsEditor />);
  await fireEvent.press(screen.getByRole('button', { name: 'Move Work out down' }));
  await waitFor(async () => expect((await settings.get()).habits[0].id).toBe('bible'));
  expect((await settings.get()).habits[1].id).toBe('workout');
});

test('editing a journal question keeps its id', async () => {
  const { settings } = await setup(<JournalQuestionsEditor />);
  const field = screen.getByLabelText('Question 4');
  await fireEvent.changeText(field, 'Za co jsem dnes vděčný:');
  await fireEvent(field, 'blur');
  await waitFor(async () => {
    const q = (await settings.get()).journalQuestions[3];
    expect(q).toEqual({ id: 'grateful', text: 'Za co jsem dnes vděčný:' });
  });
});

test('removing and adding a vitamin saves the list', async () => {
  const { settings } = await setup(<VitaminsEditor />);
  await fireEvent.press(screen.getByRole('button', { name: 'Remove Psyllium' }));
  await waitFor(async () => expect((await settings.get()).vitamins).not.toContain('Psyllium'));
  await fireEvent.changeText(screen.getByLabelText('New vitamin'), 'Vitamin C');
  await fireEvent.press(screen.getByRole('button', { name: 'Add vitamin' }));
  await waitFor(async () => expect((await settings.get()).vitamins.at(-1)).toBe('Vitamin C'));
});
