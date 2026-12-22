// The note's picture and facts in the editor: a row above the text, a column beside it when there is room.
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { NoteEditor } from '../../src/notes/NoteEditor';
import { NotesProvider } from '../../src/notes/NotesContext';
import { createNotesService } from '../../src/notes/notesService';
import { createMemoryStore } from '../../src/store';

jest.mock('expo-router', () => ({ useFocusEffect: () => undefined, router: { push: jest.fn() } }));

async function open(extra: Record<string, unknown>) {
  const store = createMemoryStore();
  const service = createNotesService(store, 'pc');
  const x = await service.createNote(extra);
  await service.saveBody(x.localId, '- [x] one\n- [ ] two');
  await render(
    <NotesProvider value={{ store, service }}>
      <NoteEditor localId={x.localId} />
    </NotesProvider>,
  );
  await waitFor(() => expect(screen.getByTestId('note-editor')).toBeTruthy());
  const wide = (width: number) =>
    fireEvent(screen.getByTestId('note-editor'), 'layout', { nativeEvent: { layout: { width, height: 800, x: 0, y: 0 } } });
  return { wide };
}

test('narrow: a row; wide: a column; the text is the same field in both, and the place opens', async () => {
  const { wide } = await open({ collection: 'money' });
  await wide(390);
  expect(within(screen.getByTestId('note-facts')).getByText('1 of 2 done, edited just now')).toBeTruthy();
  expect(screen.queryByTestId('note-aside')).toBeNull();
  await fireEvent.changeText(screen.getByDisplayValue(/one/), '- [x] one\n- [x] two');
  await wide(900);
  const aside = within(screen.getByTestId('note-aside'));
  expect(aside.getByText('2 of 2 done')).toBeTruthy(); // as typed, before it is saved
  expect(aside.getByRole('button', { name: 'Add tag' })).toBeTruthy();
  expect(screen.getByDisplayValue(/\[x\] two/)).toBeTruthy();
  await fireEvent.press(aside.getByRole('link', { name: 'Open Money' }));
  expect(router.push).toHaveBeenCalledWith('/money');
});

test('a note kept nowhere special has no picture and no link, only its facts', async () => {
  const { wide } = await open({});
  await wide(900);
  expect(within(screen.getByTestId('note-aside')).getByText('1 of 2 done')).toBeTruthy();
  expect(screen.queryByRole('link')).toBeNull();
});
