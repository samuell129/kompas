// A note's page menu (owner, 17 Dec): Bookmark, Read only, Lock, Move to, Copy path, Open in file
// explorer, File properties, Delete note.
const mockCopy = jest.fn(async (_s: string) => true);
jest.mock('expo-clipboard', () => ({ setStringAsync: (s: string) => mockCopy(s) }));
jest.mock('expo-router', () => ({ useFocusEffect: () => undefined }));
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { parseNote } from '../../src/model/note';
import { NotesProvider } from '../../src/notes/NotesContext';
import { NoteEditor } from '../../src/notes/NoteEditor';
import { createNotesService } from '../../src/notes/notesService';
import { createMemoryStore } from '../../src/store';
import { PageMenu } from '../../src/ui/PageMenu';

async function setup() {
  const store = createMemoryStore();
  const service = createNotesService(store, 'pc');
  const r = await service.createNote();
  await service.saveBody(r.localId, '# Week plan\nOne two three.');
  await service.applyTitleRename(r.localId);
  await render(
    <NotesProvider value={{ store, service }}>
      <NoteEditor localId={r.localId} onDeleted={() => undefined} />
      <PageMenu />
    </NotesProvider>,
  );
  await waitFor(() => expect(screen.getByDisplayValue('# Week plan\nOne two three.')).toBeTruthy());
  const note = async () => parseNote((await store.get(r.localId))!.content);
  return { store, note };
}

const openMenu = () => fireEvent.press(screen.getByLabelText('Page options'));
const item = (name: string) => screen.getByRole('menuitem', { name });
const labels = () =>
  within(screen.getByTestId('page-group'))
    .getAllByRole('menuitem')
    .map((x) => x.props.accessibilityLabel);

test("the note's group lists its actions in order", async () => {
  await setup();
  await openMenu();
  expect(labels()).toEqual([
    'Rich text',
    'Markdown',
    'Bookmark',
    'Read only',
    'Lock editing',
    'Move to',
    'Save as template',
    'Copy path',
    'Open in file explorer',
    'File properties…',
    'Delete note',
  ]);
});

test('Bookmark is saved in the note and ticked', async () => {
  const { note } = await setup();
  await openMenu();
  await fireEvent.press(item('Bookmark'));
  await waitFor(async () => expect((await note()).extra.bookmark).toBe(true));
  await openMenu();
  expect(item('Bookmark').props.accessibilityState).toMatchObject({ checked: true });
  await fireEvent.press(item('Bookmark'));
  await waitFor(async () => expect((await note()).extra.bookmark).toBeUndefined());
});

const editable = () => screen.getByTestId('rich-editor').props.editable;

test('Read only shows the note with no typing, on this device; picking it again allows typing', async () => {
  await setup();
  await fireEvent.press(screen.getByRole('radio', { name: 'Markdown' }));
  await openMenu();
  await fireEvent.press(item('Read only'));
  expect(screen.queryByPlaceholderText('Write in Markdown…')).toBeNull();
  expect(editable()).toBe(false);
  expect(screen.getByText('Read only')).toBeTruthy();
  await openMenu();
  await fireEvent.press(item('Read only'));
  expect(screen.getByPlaceholderText('Write in Markdown…')).toBeTruthy(); // back where it was
});

test('Lock is saved in the note: no typing, no tag changes, no Delete or Move; Unlock undoes it', async () => {
  const { note } = await setup();
  await openMenu();
  await fireEvent.press(item('Lock editing'));
  await waitFor(async () => expect((await note()).extra.locked).toBe(true));
  await waitFor(() => expect(editable()).toBe(false));
  expect(screen.queryByRole('button', { name: 'Add tag' })).toBeNull();
  expect(screen.queryByLabelText('Delete note')).toBeNull();
  await openMenu();
  expect(labels()).not.toContain('Delete note');
  expect(labels()).not.toContain('Move to');
  await fireEvent.press(item('Unlock editing'));
  await waitFor(async () => expect((await note()).extra.locked).toBeUndefined());
  await waitFor(() => expect(editable()).toBe(true));
});

test('Move to puts the note in a Health section, or back to plain Notes', async () => {
  const { note } = await setup();
  await openMenu();
  await fireEvent.press(item('Move to'));
  await fireEvent.press(item('Health'));
  await waitFor(async () => expect((await note()).extra).toMatchObject({ collection: 'health', section: 'health' }));
  await openMenu();
  await fireEvent.press(item('Move to'));
  await fireEvent.press(item('Notes'));
  await waitFor(async () => expect((await note()).extra.collection).toBeUndefined());
});

test("Copy path copies the file's place in OneDrive", async () => {
  await setup();
  await openMenu();
  await fireEvent.press(item('Copy path'));
  expect(mockCopy).toHaveBeenCalledWith('Apps/Kompas/notes/week-plan.md');
});

test('File properties shows where it is, when it changed, and how long it is', async () => {
  await setup();
  await openMenu();
  await fireEvent.press(item('File properties…'));
  const sheet = screen.getByTestId('note-properties');
  expect(within(sheet).getByText('Apps/Kompas/notes/week-plan.md')).toBeTruthy();
  expect(within(sheet).getByText('5 words')).toBeTruthy();
  await fireEvent.press(within(sheet).getByRole('button', { name: 'Done' }));
  expect(screen.queryByTestId('note-properties')).toBeNull();
});
