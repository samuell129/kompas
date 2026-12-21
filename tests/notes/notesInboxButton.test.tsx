// Notes has an Inbox button beside New note (owner, 21 Dec).
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import NotesScreen from '../../app/(tabs)/notes';
import { NotesProvider } from '../../src/notes/NotesContext';
import { createNotesService } from '../../src/notes/notesService';
import { createMemoryStore } from '../../src/store';

const mockNavigate = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), setParams: jest.fn(), navigate: mockNavigate }),
  useLocalSearchParams: () => ({}),
  useFocusEffect: () => undefined,
}));
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 390, height: 844 }),
}));

test('the Inbox button on Notes opens Inbox', async () => {
  const store = createMemoryStore();
  const service = createNotesService(store, 'pc');
  await render(
    <NotesProvider value={{ store, service }}>
      <NotesScreen />
    </NotesProvider>,
  );
  await waitFor(() => expect(screen.getByRole('button', { name: 'Inbox' })).toBeTruthy());
  await fireEvent.press(screen.getByRole('button', { name: 'Inbox' }));
  expect(mockNavigate).toHaveBeenCalledWith('/inbox');
});
