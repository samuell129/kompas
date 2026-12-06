import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { createMemoryStore } from '../../src/store';
import { createNotesService } from '../../src/notes/notesService';
import { NotesProvider } from '../../src/notes/NotesContext';
import { NoteEditor } from '../../src/notes/NoteEditor';
import { parseNote } from '../../src/model/note';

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
