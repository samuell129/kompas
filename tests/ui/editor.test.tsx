import { NoticeHost } from '../../src/ui/NoticeHost';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { createMemoryStore } from '../../src/store';
import { createNotesService } from '../../src/notes/notesService';
import { NotesProvider } from '../../src/notes/NotesContext';
import { NoteEditor } from '../../src/notes/NoteEditor';
import { parseNote, serializeNote } from '../../src/model/note';

jest.mock('expo-router', () => ({ useFocusEffect: () => undefined }));
jest.mock('../../src/ui/confirm', () => ({
  confirmDelete: (_m: string, ok: () => void) => ok(),
  confirmAction: (_t: string, _m: string, _l: string, ok: () => void) => ok(),
}));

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

test('Delete in the editor deletes the note, calls onDeleted, and a pending save never re-creates it', async () => {
  const store = createMemoryStore();
  const service = createNotesService(store, 'pc');
  const x = await service.createNote();
  await service.saveBody(x.localId, 'to delete');
  const onDeleted = jest.fn();
  const onLocalIdChange = jest.fn();
  await render(
    <NotesProvider value={{ store, service }}>
      <NoteEditor localId={x.localId} onLocalIdChange={onLocalIdChange} onDeleted={onDeleted} />
    </NotesProvider>,
  );
  await waitFor(() => expect(screen.getByDisplayValue('to delete')).toBeTruthy());
  await fireEvent.changeText(screen.getByDisplayValue('to delete'), '# Typed\nunsaved'); // save still pending
  await fireEvent.press(screen.getByLabelText('Delete note'));
  await waitFor(() => expect(onDeleted).toHaveBeenCalledTimes(1));
  await new Promise((r) => setTimeout(r, 800)); // past the save delay
  expect(await store.getAll()).toEqual([]);
  expect(onLocalIdChange).not.toHaveBeenCalled();
});

test('Delete of an uploaded note marks it deleted (sync removes it remotely) and nothing is re-created', async () => {
  const store = createMemoryStore();
  const service = createNotesService(store, 'pc');
  const x = await service.createNote();
  await service.saveBody(x.localId, 'synced');
  await store.put({ ...(await store.get(x.localId))!, driveItemId: 'D1', dirty: false });
  const onDeleted = jest.fn();
  await render(
    <NotesProvider value={{ store, service }}>
      <NoteEditor localId={x.localId} onDeleted={onDeleted} />
    </NotesProvider>,
  );
  await waitFor(() => expect(screen.getByDisplayValue('synced')).toBeTruthy());
  await fireEvent.press(screen.getByLabelText('Delete note'));
  await waitFor(() => expect(onDeleted).toHaveBeenCalled());
  await new Promise((r) => setTimeout(r, 800));
  const all = await store.getAll();
  expect(all.length).toBe(1);
  expect(all[0].deleted).toBe(true);
});

test('a save that fails as the editor closes is retried, so the typed text is not lost', async () => {
  const store = createMemoryStore();
  const service = createNotesService(store, 'pc');
  const x = await service.createNote();
  await service.saveBody(x.localId, 'old text');
  const view = await render(
    <NotesProvider value={{ store, service }}>
      <NoteEditor localId={x.localId} />
    </NotesProvider>,
  );
  await waitFor(() => expect(screen.getByDisplayValue('old text')).toBeTruthy());
  const put = jest.spyOn(store, 'put').mockRejectedValueOnce(new Error('database is locked'));
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  await fireEvent.changeText(screen.getByDisplayValue('old text'), 'typed just before closing');
  await view.unmount(); // the save on closing fails
  await waitFor(() => expect(put).toHaveBeenCalled());
  await waitFor(async () => expect(parseNote((await store.get(x.localId))!.content).body).toBe('typed just before closing'), {
    timeout: 4000,
  });
});

test("a note's page menu offers Delete note, which deletes it as the toolbar's button does", async () => {
  const { PageMenu } = require('../../src/ui/PageMenu');
  const store = createMemoryStore();
  const service = createNotesService(store, 'pc');
  const x = await service.createNote();
  await service.saveBody(x.localId, 'menu delete');
  const onDeleted = jest.fn();
  await render(
    <NotesProvider value={{ store, service }}>
      <NoteEditor localId={x.localId} onDeleted={onDeleted} />
      <PageMenu />
    </NotesProvider>,
  );
  await waitFor(() => expect(screen.getByDisplayValue('menu delete')).toBeTruthy());
  await fireEvent.press(screen.getByLabelText('Page options'));
  expect(screen.getByText('Note')).toBeTruthy();
  await fireEvent.press(screen.getByRole('menuitem', { name: 'Delete note' }));
  await waitFor(() => expect(onDeleted).toHaveBeenCalledTimes(1));
});

test('Undo after Delete brings the note back with what was typed last, also when sync finished the delete', async () => {
  const store = createMemoryStore();
  const service = createNotesService(store, 'pc');
  const x = await service.createNote();
  await service.saveBody(x.localId, 'long note');
  await store.put({ ...(await store.get(x.localId))!, driveItemId: 'D1', dirty: false });
  const onDeleted = jest.fn();
  await render(
    <NotesProvider value={{ store, service }}>
      <NoteEditor localId={x.localId} onDeleted={onDeleted} />
      <NoticeHost />
    </NotesProvider>,
  );
  await waitFor(() => expect(screen.getByDisplayValue('long note')).toBeTruthy());
  await fireEvent.changeText(screen.getByDisplayValue('long note'), 'long note, and the last words');
  await fireEvent.press(screen.getByLabelText('Delete note'));
  await waitFor(() => expect(screen.getByText('Note deleted')).toBeTruthy());
  await store.remove(x.localId); // sync
  await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
  await waitFor(async () => expect(parseNote((await store.get(x.localId))!.content).body).toBe('long note, and the last words'));
});

test('a delete that fails says so and keeps the note open for typing', async () => {
  const store = createMemoryStore();
  const service = createNotesService(store, 'pc');
  const x = await service.createNote();
  await service.saveBody(x.localId, 'keep me');
  const onDeleted = jest.fn();
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  await render(
    <NotesProvider value={{ store, service }}>
      <NoteEditor localId={x.localId} onDeleted={onDeleted} />
      <NoticeHost />
    </NotesProvider>,
  );
  await waitFor(() => expect(screen.getByDisplayValue('keep me')).toBeTruthy());
  jest.spyOn(store, 'remove').mockRejectedValueOnce(new Error('disk full'));
  await fireEvent.press(screen.getByLabelText('Delete note'));
  await waitFor(() => expect(screen.getByText('Note not deleted')).toBeTruthy());
  expect(onDeleted).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByDisplayValue('keep me'), 'keep me, more');
  await waitFor(async () => expect(parseNote((await store.get(x.localId))!.content).body).toBe('keep me, more'), { timeout: 3000 });
  await fireEvent.press(screen.getByRole('button', { name: 'Dismiss' }));
});
