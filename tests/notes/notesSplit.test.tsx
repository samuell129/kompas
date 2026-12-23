// The PC: the list and the open note side by side; Rich text and Markdown are in the note's menu.
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import NotesScreen from '../../app/(tabs)/notes';
import { NotesProvider } from '../../src/notes/NotesContext';
import { createNotesService } from '../../src/notes/notesService';
import { createMemoryStore } from '../../src/store';

const mockSet = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), setParams: mockSet }),
  useLocalSearchParams: () => mockParams,
  useFocusEffect: () => undefined,
}));
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 1440, height: 900 }),
}));

async function seeded(open?: 'first') {
  const store = createMemoryStore();
  const service = createNotesService(store, 'pc');
  const a = await service.createNote();
  await service.saveBody(a.localId, '# Kitchen\n\nThe **electricians** come back');
  const b = await service.createNote();
  await service.saveBody(b.localId, '# Ideas');
  mockParams = open ? { open: a.localId } : {};
  await render(
    <NotesProvider value={{ store, service }}>
      <NotesScreen />
    </NotesProvider>,
  );
  await waitFor(() => expect(screen.getByText('Kitchen')).toBeTruthy());
  return { a, b };
}

test('nothing open yet says so; a tap opens the note beside the list', async () => {
  const { b } = await seeded();
  expect(within(screen.getByTestId('split-detail')).getByText('Choose a note from the list.')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Ideas' }));
  expect(mockSet).toHaveBeenCalledWith({ open: b.localId });
});

test('the open note is marked in the list, which shows its first words', async () => {
  await seeded('first');
  expect(screen.getByText(/The electricians come back$/)).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Kitchen' }).props.accessibilityState).toMatchObject({ selected: true });
  expect(within(screen.getByTestId('split-detail')).getByTestId('note-editor')).toBeTruthy();
});
