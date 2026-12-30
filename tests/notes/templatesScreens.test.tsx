// Note templates on screen: chips in an empty note, Save as template in the page menu, the list in Settings.
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useFocusEffect: () => undefined,
  router: { push: (h: string) => mockPush(h) },
  Stack: { Screen: () => null },
}));
import { allPapers } from '../../src/ui/paper';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { parseNote } from '../../src/model/note';
import { NotesProvider } from '../../src/notes/NotesContext';
import { NoteEditor } from '../../src/notes/NoteEditor';
import { createNotesService } from '../../src/notes/notesService';
import { createSettingsService } from '../../src/settings/sharedSettings';
import { TemplatesEditor } from '../../src/settings/TemplatesEditor';
import { createMemoryStore } from '../../src/store';
import { PageMenu } from '../../src/ui/PageMenu';
import { NoticeHost } from '../../src/ui/NoticeHost';

const world = () => {
  const store = createMemoryStore();
  const templates = async () =>
    (await store.getAll())
      .filter((r) => !r.deleted && r.path.startsWith('templates/'))
      .map((r) => ({ localId: r.localId, path: r.path, ...parseNote(r.content) }))
      .sort((a, b) => Number(a.extra.order) - Number(b.extra.order));
  return { store, service: createNotesService(store, 'pc'), templates };
};

async function openNote(body = '', w = world()) {
  const r = await w.service.createNote();
  if (body) await w.service.saveBody(r.localId, body);
  await render(
    <NotesProvider value={{ store: w.store, service: w.service }}>
      <NoteEditor localId={r.localId} onDeleted={() => undefined} />
      <PageMenu />
      <NoticeHost />
    </NotesProvider>,
  );
  return { ...w, id: r.localId, note: async () => parseNote((await w.store.get(r.localId))!.content) };
}

const chip = (name: string) => screen.queryByRole('button', { name: `Start with ${name}` });

test('an empty note offers the templates; one press writes the outline and the offer goes', async () => {
  const { note, templates } = await openNote();
  await waitFor(() => expect(chip('Meeting')).toBeTruthy());
  await fireEvent.press(chip('Meeting')!);
  await waitFor(async () => expect((await note()).body).toMatch(/^# Meeting \d{1,2} \w+\n\n## Who was there/));
  expect(screen.queryByTestId('template-chips')).toBeNull();
  expect(await templates()).toEqual([]); // using one does not write the list
});

test('a note with text offers nothing', async () => {
  await openNote('Shopping');
  await waitFor(() => expect(screen.getByDisplayValue('Shopping')).toBeTruthy());
  expect(screen.queryByTestId('template-chips')).toBeNull();
});

test('Save as template puts the note at the end of the list, with Undo', async () => {
  const { templates } = await openNote('# Weekly planning\n- [x] Post');
  await waitFor(() => expect(screen.getByDisplayValue(/Weekly planning/)).toBeTruthy());
  await fireEvent.press(screen.getByLabelText('Page options'));
  await fireEvent.press(screen.getByRole('menuitem', { name: 'Save as template' }));
  await waitFor(async () => expect((await templates()).at(-1)?.body).toBe('# Weekly planning\n- [ ] Post'));
  expect(await templates()).toHaveLength(5);
  await waitFor(() => expect(screen.getByText('Saved as template: Weekly planning')).toBeTruthy());
  await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
  await waitFor(async () => expect(await templates()).toHaveLength(4));
});

const openSettings = async (w = world()) => {
  await render(
    <NotesProvider value={{ store: w.store, service: w.service }}>
      <TemplatesEditor />
      <NoticeHost />
    </NotesProvider>,
  );
  await waitFor(() => expect(screen.getByRole('button', { name: 'Edit Meeting' })).toBeTruthy());
  return w;
};

test('Settings: a press opens the template to edit', async () => {
  const { templates } = await openSettings();
  await fireEvent.press(screen.getByRole('button', { name: 'Edit Trip' }));
  await waitFor(() => expect(mockPush).toHaveBeenCalled());
  const trip = (await templates()).find((x) => x.path === 'templates/trip.md')!;
  expect(mockPush).toHaveBeenLastCalledWith(`/template/${trip.localId}`);
});

test('Settings: moving one changes the order', async () => {
  const { templates } = await openSettings();
  await fireEvent.press(screen.getByRole('button', { name: 'Move Trip' }));
  await fireEvent.press(screen.getByRole('menuitem', { name: 'Move up' }));
  await waitFor(async () =>
    expect((await templates()).map((x) => x.path.slice(10, -3))).toEqual(['meeting', 'trip', 'bible-study', 'book-notes']),
  );
});

test('Settings: with every template deleted the starters stay away', async () => {
  const w = await openSettings();
  for (const name of ['Meeting', 'Bible study', 'Trip', 'Book notes']) {
    await fireEvent.press(screen.getByRole('button', { name: `Delete ${name}` }));
    await waitFor(() => expect(screen.queryByRole('button', { name: `Delete ${name}` })).toBeNull());
  }
  expect(screen.getByText('No templates yet.')).toBeTruthy();
  expect((await createSettingsService(w.store).get()).templatesOwn).toBe(true);
});

test('a private note neither offers templates nor becomes one', async () => {
  const w = world();
  const empty = await w.service.createNote();
  const full = await w.service.createNote();
  await w.service.saveBody(full.localId, '# Diary\ntext');
  const show = (id: string) => (
    <NotesProvider value={{ store: w.store, service: w.service, inPrivate: true }}>
      <NoteEditor key={id} localId={id} onDeleted={() => undefined} />
      <PageMenu />
    </NotesProvider>
  );
  const view = await render(show(empty.localId));
  await waitFor(() => expect(screen.getByTestId('note-editor')).toBeTruthy());
  expect(screen.queryByTestId('template-chips')).toBeNull();
  await view.rerender(show(full.localId));
  await waitFor(() => expect(screen.getByDisplayValue(/Diary/)).toBeTruthy());
  await fireEvent.press(screen.getByLabelText('Page options'));
  expect(screen.getByRole('menuitem', { name: 'Copy path' })).toBeTruthy();
  expect(screen.queryByRole('menuitem', { name: 'Save as template' })).toBeNull();
  // Nothing to print either: a private note never leaves for a PDF.
  expect(allPapers()).toEqual([]);
});
