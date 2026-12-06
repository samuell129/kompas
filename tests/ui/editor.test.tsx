import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { createMemoryStore } from '../../src/store';
import { createNotesService } from '../../src/notes/notesService';
import { NotesProvider } from '../../src/notes/NotesContext';
import { NoteEditor } from '../../src/notes/NoteEditor';
import { parseNote, serializeNote } from '../../src/model/note';

jest.mock('expo-router', () => ({ useFocusEffect: () => undefined }));

test('switching notes shows the new body and never saves old text into it', async () => {
  const store = createMemoryStore();
  const service = createNotesService(store, 'pc');
  const a = await service.createNote();
  const b = await service.createNote();
  await service.saveBody(a.localId, 'alpha text');
  await service.saveBody(b.localId, 'beta text');
  const ui = (id: string) => (
    <NotesProvider value={{ store, service }}>
      <NoteEditor localId={id} />
    </NotesProvider>
  );
  const view = await render(ui(a.localId));
  await waitFor(() => expect(screen.getByDisplayValue('alpha text')).toBeTruthy());
  await view.rerender(ui(b.localId));
  await waitFor(() => expect(screen.getByDisplayValue('beta text')).toBeTruthy());
  expect(screen.queryByDisplayValue('alpha text')).toBeNull();
  await fireEvent.changeText(screen.getByDisplayValue('beta text'), 'beta text!');
  await waitFor(async () => expect(parseNote((await store.get(b.localId))!.content).body).toBe('beta text!'), { timeout: 2000 });
  expect(parseNote((await store.get(a.localId))!.content).body).toBe('alpha text');
});

async function setupOpen(initial: string) {
  const store = createMemoryStore();
  const service = createNotesService(store, 'pc');
  const x = await service.createNote();
  await service.saveBody(x.localId, initial);
  const onLocalIdChange = jest.fn();
  await render(
    <NotesProvider value={{ store, service }}>
      <NoteEditor localId={x.localId} onLocalIdChange={onLocalIdChange} />
    </NotesProvider>,
  );
  await waitFor(() => expect(screen.getByDisplayValue(initial)).toBeTruthy());
  // what sync does on a pull `download`: replace the record's content
  const replaceExternally = async (body: string) => {
    const r = (await store.get(x.localId))!;
    const p = parseNote(r.content);
    p.body = body;
    await store.put({ ...r, content: serializeNote(p), dirty: false });
  };
  return { store, service, x, onLocalIdChange, replaceExternally };
}

test('no pending edits: an external content change shows up in the editor', async () => {
  const { replaceExternally } = await setupOpen('old text');
  await replaceExternally('remote text');
  await waitFor(() => expect(screen.getByDisplayValue('remote text')).toBeTruthy());
  expect(screen.queryByDisplayValue('old text')).toBeNull();
});

test('pending edits + external change: typed text goes to a conflict copy, the note keeps the external text', async () => {
  const { store, x, replaceExternally } = await setupOpen('old text');
  await fireEvent.changeText(screen.getByDisplayValue('old text'), 'my typed text');
  await replaceExternally('remote text');
  await waitFor(() => expect(screen.getByText(/your version was saved as a copy/)).toBeTruthy(), { timeout: 2000 });
  expect(parseNote((await store.get(x.localId))!.content).body).toBe('remote text');
  const copies = (await store.getAll()).filter((r) => r.localId !== x.localId);
  expect(copies.length).toBe(1);
  expect(parseNote(copies[0].content).body).toBe('my typed text');
  expect(parseNote(copies[0].content).extra.conflictOf).toBe(parseNote(x.content).id);
  expect(copies[0].path).toMatch(/^notes\/untitled \(conflict pc \d{4}-\d\d-\d\d \d{4}\)\.md$/);
  // the editor now shows the note's current (external) text
  await waitFor(() => expect(screen.getByDisplayValue('remote text')).toBeTruthy());
});

test('note removed by sync while typing: the text is re-created as a new note and the editor switches to it', async () => {
  const { store, x, onLocalIdChange } = await setupOpen('old text');
  await fireEvent.changeText(screen.getByDisplayValue('old text'), '# Kept\nmy typed text');
  await store.remove(x.localId);
  await waitFor(() => expect(onLocalIdChange).toHaveBeenCalled(), { timeout: 2000 });
  const newId = onLocalIdChange.mock.calls[0][0] as string;
  const rec = (await store.get(newId))!;
  expect(rec.path).toBe('notes/kept.md');
  expect(parseNote(rec.content).body).toBe('# Kept\nmy typed text');
  await waitFor(() => expect(screen.getByDisplayValue('# Kept\nmy typed text')).toBeTruthy());
  expect(screen.queryByText('Not saved')).toBeNull();
});
