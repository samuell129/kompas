// The notes list opened from a Health section (spec 8.11): ?collection=&section= filter the list,
// and New note writes both fields onto the note.
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import NotesScreen from '../../app/(tabs)/notes';
import { parseNote, serializeNote } from '../../src/model/note';
import { NotesProvider } from '../../src/notes/NotesContext';
import { createNotesService } from '../../src/notes/notesService';
import { createMemoryStore } from '../../src/store';

const mockPush = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, setParams: jest.fn() }),
  useLocalSearchParams: () => mockParams,
  useFocusEffect: () => undefined,
}));
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 390, height: 844 }),
}));

const note = (title: string, extra: Record<string, unknown>) =>
  serializeNote({ id: null, type: 'note', created: null, updated: null, tags: [], extra, body: `# ${title}\n`, hadFrontmatter: true });

async function open(params: Record<string, string>) {
  mockParams = params;
  mockPush.mockClear();
  const store = createMemoryStore();
  const service = createNotesService(store, 'pc');
  await store.put({
    localId: 'a',
    driveItemId: null,
    path: 'notes/a.md',
    content: note('Protein plan', { collection: 'health', section: 'jidelnicek' }),
    baseContent: null,
    remoteETag: null,
    remoteCTag: null,
    dirty: true,
    pendingRename: null,
    deleted: false,
  });
  await store.put({
    localId: 'b',
    driveItemId: null,
    path: 'notes/b.md',
    content: note('Knee rehab', { collection: 'health', section: 'health' }),
    baseContent: null,
    remoteETag: null,
    remoteCTag: null,
    dirty: true,
    pendingRename: null,
    deleted: false,
  });
  await store.put({
    localId: 'c',
    driveItemId: null,
    path: 'notes/c.md',
    content: note('Shopping', {}),
    baseContent: null,
    remoteETag: null,
    remoteCTag: null,
    dirty: true,
    pendingRename: null,
    deleted: false,
  });
  await render(
    <NotesProvider value={{ store, service }}>
      <NotesScreen />
    </NotesProvider>,
  );
  return store;
}

test('a section filter shows only its notes, and New note is filed in it', async () => {
  const store = await open({ collection: 'health', section: 'jidelnicek' });
  expect(await screen.findByText('Protein plan')).toBeTruthy();
  expect(screen.queryByText('Knee rehab')).toBeNull();
  expect(screen.queryByText('Shopping')).toBeNull();
  expect(screen.getByText('Jídelníček')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'New note' }));
  await waitFor(() => expect(mockPush).toHaveBeenCalled());
  const made = (await store.getAll()).find((r) => !['a', 'b', 'c'].includes(r.localId))!;
  expect(parseNote(made.content).extra).toMatchObject({ collection: 'health', section: 'jidelnicek' });
});

test('without params every note shows', async () => {
  await open({});
  expect(await screen.findByText('Protein plan')).toBeTruthy();
  expect(screen.getByText('Knee rehab')).toBeTruthy();
  expect(screen.getByText('Shopping')).toBeTruthy();
});
