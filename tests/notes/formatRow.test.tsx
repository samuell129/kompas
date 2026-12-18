// The phone's format row (layout A, 17 Dec): the same commands as the right-click menu, in a row
// shown while a note is being edited.
jest.mock('expo-router', () => ({ useFocusEffect: () => undefined }));
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { NotesProvider } from '../../src/notes/NotesContext';
import { NoteEditor } from '../../src/notes/NoteEditor';
import { createNotesService } from '../../src/notes/notesService';
import { createMemoryStore } from '../../src/store';

test('Bold wraps the selected words, Heading turns the line into a heading, ＋ shows Insert', async () => {
  const store = createMemoryStore();
  const service = createNotesService(store, 'pc');
  const r = await service.createNote();
  await service.saveBody(r.localId, '# Plan\nthree things');
  await render(
    <NotesProvider value={{ store, service }}>
      <NoteEditor localId={r.localId} onDeleted={() => undefined} />
    </NotesProvider>,
  );
  await fireEvent.press(await screen.findByRole('radio', { name: 'Markdown' }));
  const input = await screen.findByDisplayValue('# Plan\nthree things');
  await fireEvent(input, 'selectionChange', { nativeEvent: { selection: { start: 7, end: 12 } } });
  await fireEvent.press(screen.getByRole('button', { name: 'Bold' }));
  await waitFor(() => expect(screen.getByDisplayValue('# Plan\n**three** things')).toBeTruthy());
  await fireEvent(input, 'selectionChange', { nativeEvent: { selection: { start: 8, end: 8 } } });
  await fireEvent.press(screen.getByRole('button', { name: 'Heading' }));
  await waitFor(() => expect(screen.getByDisplayValue('# Plan\n# **three** things')).toBeTruthy());
  await fireEvent.press(screen.getByRole('button', { name: 'More formatting' }));
  expect(screen.getByRole('button', { name: 'Table' })).toBeTruthy();
});

test('🎨 shows text and highlight colours; picking one colours the selected words', async () => {
  const store = createMemoryStore();
  const service = createNotesService(store, 'pc');
  const r = await service.createNote();
  await service.saveBody(r.localId, '# Plan\nthree things');
  await render(
    <NotesProvider value={{ store, service }}>
      <NoteEditor localId={r.localId} onDeleted={() => undefined} />
    </NotesProvider>,
  );
  await fireEvent.press(await screen.findByRole('radio', { name: 'Markdown' }));
  const input = await screen.findByDisplayValue('# Plan\nthree things');
  await fireEvent(input, 'selectionChange', { nativeEvent: { selection: { start: 7, end: 12 } } });
  await fireEvent.press(screen.getByRole('button', { name: 'More formatting' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Colors' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Text color Red' }));
  await waitFor(() => expect(screen.getByDisplayValue('# Plan\n<span style="color:#FF6B6B">three</span> things')).toBeTruthy());
  expect(screen.getByRole('button', { name: 'No highlight' })).toBeTruthy();
});
