import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { createMemoryStore } from '../../src/store';
import { createNotesService } from '../../src/notes/notesService';
import { NotesProvider } from '../../src/notes/NotesContext';
import InboxScreen from '../../app/(tabs)/index';

jest.mock('expo-router', () => ({ useFocusEffect: () => undefined, useRouter: () => ({ push: () => undefined }) }));

describe('inbox', () => {
  async function setup() {
    const store = createMemoryStore();
    const service = createNotesService(store, 'pc');
    await render(
      <NotesProvider value={{ store, service }}>
        <InboxScreen />
      </NotesProvider>,
    );
    return { store, service };
  }

  test('typing text and pressing Enter saves an idea and clears the box', async () => {
    await setup();
    const input = screen.getByPlaceholderText('Capture an idea…');
    await fireEvent.changeText(input, 'buy milk');
    await fireEvent(input, 'submitEditing');
    await waitFor(() => expect(screen.getByText('buy milk')).toBeTruthy());
    await waitFor(() => expect(screen.getByPlaceholderText('Capture an idea…').props.value).toBe(''));
  });

  test('whitespace-only text is ignored', async () => {
    const { store } = await setup();
    const input = screen.getByPlaceholderText('Capture an idea…');
    await fireEvent.changeText(input, '   ');
    await fireEvent(input, 'submitEditing');
    await new Promise((r) => setTimeout(r, 20));
    expect(await store.getAll()).toHaveLength(0);
  });

  test('text is kept when saving fails', async () => {
    const { service } = await setup();
    jest.spyOn(service, 'createIdea').mockRejectedValue(new Error('boom'));
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const input = screen.getByPlaceholderText('Capture an idea…');
    await fireEvent.changeText(input, 'keep me');
    await fireEvent(input, 'submitEditing');
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.getByPlaceholderText('Capture an idea…').props.value).toBe('keep me');
  });
});
