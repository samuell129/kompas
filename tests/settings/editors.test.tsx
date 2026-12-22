import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { createMemoryStore } from '../../src/store';
import { createNotesService } from '../../src/notes/notesService';
import { NotesProvider } from '../../src/notes/NotesContext';
import { createSettingsService } from '../../src/settings/sharedSettings';
import { HabitsEditor } from '../../src/settings/HabitsEditor';
import { JournalQuestionsEditor, VitaminsEditor } from '../../src/settings/ListEditor';
import { HabitRows } from '../../src/ui/HabitRows';
import { vitaminKey } from '../../src/days/dayFields';

async function setup(children: React.ReactNode) {
  const store = createMemoryStore();
  const settings = createSettingsService(store);
  await render(<NotesProvider value={{ store, service: createNotesService(store, 'pc') }}>{children}</NotesProvider>);
  return { settings, store };
}

/** Every write to the store takes a moment, so a second tap comes before the screen shows the first. */
function slowWrites(store: ReturnType<typeof createMemoryStore>) {
  const put = store.put.bind(store);
  jest.spyOn(store, 'put').mockImplementation(async (r) => {
    await new Promise((done) => setTimeout(done, 30));
    return put(r);
  });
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
  expect((await settings.get()).habits.map((h) => h.id)).toEqual([
    'workout',
    'bible',
    'journal',
    'vitamins',
    'learn',
    'selfcare',
    'family',
  ]);
});

test('retiring a habit hides it from today and Restore brings it back', async () => {
  const { settings } = await setup(
    <>
      <HabitsEditor />
      <HabitRows dateKey="2026-12-08" />
    </>,
  );
  expect(screen.getByRole('checkbox', { name: 'Bible' })).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Edit Bible' }));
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

test('the seven colours stay as recommended swatches and still save on tap', async () => {
  const { settings } = await setup(<HabitsEditor />);
  await fireEvent.press(screen.getByRole('button', { name: 'Edit Bible' }));
  await fireEvent.press(screen.getByRole('radio', { name: 'Bible green' }));
  await waitFor(async () => expect((await settings.get()).habits[1].color).toBe('#34C759'));
});

test('a custom colour from the picker saves as an upper-case hex code', async () => {
  const { settings } = await setup(<HabitsEditor />);
  await fireEvent.press(screen.getByRole('button', { name: 'Edit Bible' }));
  await fireEvent.press(screen.getByRole('radio', { name: 'Bible custom colour' }));
  const hex = screen.getByLabelText('Colour code of Bible');
  await fireEvent.changeText(hex, '1a7f6b');
  await fireEvent(hex, 'blur');
  await waitFor(async () => expect((await settings.get()).habits[1].color).toBe('#1A7F6B'));
  await waitFor(() => expect(screen.getByRole('radio', { name: 'Bible custom colour' }).props.accessibilityState.selected).toBe(true));
});

test('a colour code that is not a colour is not saved', async () => {
  const { settings } = await setup(<HabitsEditor />);
  await fireEvent.press(screen.getByRole('button', { name: 'Edit Bible' }));
  await fireEvent.press(screen.getByRole('radio', { name: 'Bible custom colour' }));
  const hex = screen.getByLabelText('Colour code of Bible');
  await fireEvent.changeText(hex, 'blue-ish');
  await fireEvent(hex, 'blur');
  await new Promise((r) => setTimeout(r, 50));
  expect((await settings.get()).habits[1].color).toBe('#AF52DE');
});

test('a new journal question never gets the id of a removed one, so old answers do not reattach', async () => {
  const { settings } = await setup(<JournalQuestionsEditor />);
  await fireEvent.press(screen.getByRole('button', { name: 'Remove question 3' })); // id joy
  await waitFor(async () => expect((await settings.get()).journalQuestions.map((q) => q.id)).not.toContain('joy'));
  await fireEvent.changeText(screen.getByLabelText('New question'), 'Joy');
  await fireEvent.press(screen.getByRole('button', { name: 'Add question' }));
  await waitFor(async () => expect((await settings.get()).journalQuestions).toHaveLength(6));
  const ids = (await settings.get()).journalQuestions.map((q) => q.id);
  expect(ids.slice(0, 5)).toEqual(['happened', 'felt', 'grateful', 'learned', 'tomorrow']); // kept as they were
  expect(ids[5]).not.toBe('joy');
  expect(ids[5]).toMatch(/^joy-[a-z0-9]+$/);
});

test('two quick changes to journal questions both stay (each is made to the latest saved list)', async () => {
  const { settings, store } = await setup(<JournalQuestionsEditor />);
  slowWrites(store);
  await fireEvent.press(screen.getByRole('button', { name: 'Move question 1 down' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Remove question 6' })); // the list on screen is not updated yet
  await waitFor(async () =>
    expect((await settings.get()).journalQuestions.map((q) => q.id)).toEqual(['felt', 'happened', 'joy', 'grateful', 'learned']),
  );
});

test('two quick vitamin removals both stay', async () => {
  const { settings, store } = await setup(<VitaminsEditor />);
  slowWrites(store);
  await fireEvent.press(screen.getByRole('button', { name: 'Remove Psyllium' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Remove Zinek' }));
  await waitFor(async () =>
    expect((await settings.get()).vitamins).toEqual(['Vitamin D', 'Omega 3', 'Železo', 'Vitamin K', 'Ashwagandha', 'Kreatin', 'Magnesium']),
  );
});

describe('a vitamin name that matches another listed one is refused (ticks are kept by its key)', () => {
  async function vitamins(list: string[]) {
    const out = await setup(<VitaminsEditor />);
    await out.settings.update({ vitamins: list });
    await screen.findByLabelText(`Vitamin ${list[0]}`);
    return out;
  }
  const add = async (name: string) => {
    await fireEvent.changeText(screen.getByLabelText('New vitamin'), name);
    await fireEvent.press(screen.getByRole('button', { name: 'Add vitamin' }));
  };
  const rename = async (from: string, to: string) => {
    const box = screen.getByLabelText(`Vitamin ${from}`);
    await fireEvent.changeText(box, to);
    await fireEvent(box, 'blur');
  };

  test('adding "Zinek" to zinek is refused; zinek keeps its key', async () => {
    const { settings } = await vitamins(['zinek', 'Omega 3']);
    await add('Zinek');
    expect(await screen.findByText('Already listed as zinek.')).toBeTruthy();
    expect((await settings.get()).vitamins).toEqual(['zinek', 'Omega 3']);
    expect(vitaminKey('zinek')).toBe('vitamin-zinek');
  });

  test('renaming another vitamin to "ZINEK" is refused', async () => {
    const { settings } = await vitamins(['zinek', 'Omega 3']);
    await rename('Omega 3', 'ZINEK');
    expect(await screen.findByText('Already listed as zinek.')).toBeTruthy();
    expect((await settings.get()).vitamins).toEqual(['zinek', 'Omega 3']);
  });

  test('a second emoji-only name is refused', async () => {
    const { settings } = await vitamins(['💊', 'Omega 3']);
    await add('🐟');
    expect(await screen.findByText('Already listed as 💊.')).toBeTruthy();
    expect((await settings.get()).vitamins).toEqual(['💊', 'Omega 3']);
  });

  test('the message goes once the list changes', async () => {
    const { settings } = await vitamins(['zinek', 'Omega 3', 'Kreatin']);
    await add('Zinek');
    expect(await screen.findByText('Already listed as zinek.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Remove Kreatin' }));
    await waitFor(async () => expect((await settings.get()).vitamins).toEqual(['zinek', 'Omega 3']));
    await waitFor(() => expect(screen.queryByText('Already listed as zinek.')).toBeNull());
  });

  test('renaming zinek to "Zinek" (same key) is allowed', async () => {
    const { settings } = await vitamins(['zinek', 'Omega 3']);
    await rename('zinek', 'Zinek');
    await waitFor(async () => expect((await settings.get()).vitamins).toEqual(['Zinek', 'Omega 3']));
    expect(screen.queryByText(/Already listed/)).toBeNull();
  });
});

test('a habit opens to show its colours and how-label, and closes again', async () => {
  await setup(<HabitsEditor />);
  expect(screen.queryByRole('radio', { name: 'Bible green' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Edit Bible' }));
  expect(screen.getByRole('radio', { name: 'Bible green' })).toBeTruthy();
  expect(screen.getByLabelText('How label of Bible')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Edit Bible' }));
  expect(screen.queryByRole('radio', { name: 'Bible green' })).toBeNull();
});

test('a new habit counts from today', async () => {
  jest.useFakeTimers({ advanceTimers: true, now: new Date(2026, 11, 22, 23, 30) });
  try {
    const { settings } = await setup(<HabitsEditor />);
    await fireEvent.changeText(screen.getByLabelText('New habit'), 'Read');
    await fireEvent.press(screen.getByRole('button', { name: 'Add habit' }));
    await waitFor(async () => expect((await settings.get()).habits.at(-1)).toMatchObject({ id: 'read', from: '2026-12-22' }));
  } finally {
    jest.useRealTimers();
  }
});
