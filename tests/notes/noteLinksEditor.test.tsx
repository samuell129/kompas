// In the editor: [[ opens a list of notes and puts a link in; Preview opens linked notes; Linked from
// lists notes that link here; the tag row adds and removes tags (owner's picks A + A, 17 Dec).
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { createMemoryStore } from '../../src/store';
import { createNotesService } from '../../src/notes/notesService';
import { NotesProvider } from '../../src/notes/NotesContext';
import { NoteEditor } from '../../src/notes/NoteEditor';
import { parseNote } from '../../src/model/note';

jest.mock('expo-router', () => ({ useFocusEffect: () => undefined }));

async function setup(bodies: Record<string, string>) {
  const store = createMemoryStore();
  const service = createNotesService(store, 'pc');
  const ids: Record<string, { localId: string; id: string }> = {};
  for (const [k, body] of Object.entries(bodies)) {
    const r = await service.createNote();
    await service.saveBody(r.localId, body);
    ids[k] = { localId: r.localId, id: await service.ensureId(r.localId) };
  }
  const bodyOf = async (k: string) => parseNote((await store.get(ids[k].localId))!.content).body;
  const tagsOf = async (k: string) => parseNote((await store.get(ids[k].localId))!.content).tags;
  return { store, service, ids, bodyOf, tagsOf };
}

const input = () => screen.getByPlaceholderText('Write in Markdown…');

test('typing [[ lists notes by title; picking one puts a link to its id in the text', async () => {
  const s = await setup({ plan: '# Plan\nStart ', week: '# Week plan', other: '# Groceries' });
  await render(
    <NotesProvider value={{ store: s.store, service: s.service }}>
      <NoteEditor localId={s.ids.plan.localId} />
    </NotesProvider>,
  );
  await fireEvent.press(await screen.findByRole('radio', { name: 'Markdown' }));
  await waitFor(() => expect(input()).toBeTruthy());
  await fireEvent.changeText(input(), '# Plan\nStart [[wee');
  const list = screen.getByTestId('link-picker');
  expect(within(list).queryByLabelText('Link to Groceries')).toBeNull();
  await fireEvent.press(within(list).getByLabelText('Link to Week plan'));
  expect(screen.queryByTestId('link-picker')).toBeNull();
  await waitFor(async () => expect(await s.bodyOf('plan')).toBe(`# Plan\nStart [Week plan](note:${s.ids.week.id})`));
});

test('+ New note makes a note with the typed name and links to it', async () => {
  const s = await setup({ plan: '# Plan' });
  await render(
    <NotesProvider value={{ store: s.store, service: s.service }}>
      <NoteEditor localId={s.ids.plan.localId} />
    </NotesProvider>,
  );
  await fireEvent.press(await screen.findByRole('radio', { name: 'Markdown' }));
  await waitFor(() => expect(input()).toBeTruthy());
  await fireEvent.changeText(input(), '# Plan\nSee [[Bean soup');
  await fireEvent.press(screen.getByLabelText('New note "Bean soup"'));
  await waitFor(async () => {
    const all = (await s.store.getAll()).map((r) => parseNote(r.content));
    const made = all.find((p) => p.body === '# Bean soup');
    expect(made?.id).toBeTruthy();
    expect(await s.bodyOf('plan')).toBe(`# Plan\nSee [Bean soup](note:${made!.id})`);
  });
});

test("Rich text shows a link under the note's current name and opens it; Linked from lists notes that link here", async () => {
  const s = await setup({ week: '# Week plan', goals: '# Goals' });
  await s.service.saveBody(s.ids.goals.localId, `# Goals\nKeep the [Old name](note:${s.ids.week.id}) every Sunday.`);
  const opened: string[] = [];
  const view = await render(
    <NotesProvider value={{ store: s.store, service: s.service }}>
      <NoteEditor localId={s.ids.goals.localId} onOpenNote={(id) => opened.push(id)} />
    </NotesProvider>,
  );
  // A note opens in Rich text, its link under the linked note's current name.
  await waitFor(() =>
    expect(screen.getByTestId('rich-editor').props.value).toBe(`# Goals\nKeep the [Week plan](note:${s.ids.week.id}) every Sunday.`),
  );
  expect(screen.queryByPlaceholderText('Write in Markdown…')).toBeNull();
  await fireEvent.press(screen.getByLabelText('Open first link'));
  expect(opened).toEqual([s.ids.week.localId]);
  // Nothing was typed, so the file keeps its own text.
  expect(await s.bodyOf('goals')).toBe(`# Goals\nKeep the [Old name](note:${s.ids.week.id}) every Sunday.`);

  await view.rerender(
    <NotesProvider value={{ store: s.store, service: s.service }}>
      <NoteEditor localId={s.ids.week.localId} onOpenNote={(id) => opened.push(id)} />
    </NotesProvider>,
  );
  const from = await screen.findByTestId('linked-from');
  expect(within(from).getByText('Keep the Week plan every Sunday.')).toBeTruthy();
  await fireEvent.press(within(from).getByLabelText('Open Goals'));
  expect(opened).toEqual([s.ids.week.localId, s.ids.goals.localId]);
});

test('the tag row: + Tag suggests tags in use, Enter adds a new one, ✕ removes', async () => {
  const s = await setup({ soup: '# Bean soup', bread: '# Bread' });
  await s.service.setTags(s.ids.bread.localId, ['recipe']);
  await render(
    <NotesProvider value={{ store: s.store, service: s.service }}>
      <NoteEditor localId={s.ids.soup.localId} />
    </NotesProvider>,
  );
  await waitFor(() => expect(screen.getByTestId('rich-editor')).toBeTruthy());
  await fireEvent.press(screen.getByRole('button', { name: 'Add tag' }));
  await fireEvent.changeText(screen.getByLabelText('New tag'), 'Re');
  await fireEvent.press(screen.getByRole('button', { name: 'Tag recipe' }));
  await waitFor(async () => expect(await s.tagsOf('soup')).toEqual(['recipe']));
  await fireEvent.press(screen.getByRole('button', { name: 'Add tag' }));
  await fireEvent.changeText(screen.getByLabelText('New tag'), 'Winter food');
  await fireEvent(screen.getByLabelText('New tag'), 'submitEditing');
  await waitFor(async () => expect(await s.tagsOf('soup')).toEqual(['recipe', 'winter-food']));
  await fireEvent.press(await screen.findByRole('button', { name: 'Remove tag recipe' }));
  await waitFor(async () => expect(await s.tagsOf('soup')).toEqual(['winter-food']));
});
