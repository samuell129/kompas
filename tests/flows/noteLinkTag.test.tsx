// Phase 6 flow 2 of 4: note → link → tag → found. A new note linked to another and tagged is found
// by its tag in Notes and by its words in Search, and the linked note lists it under Linked from,
// under the linked note's new name after a rename.
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { View } from 'react-native';
import NotesScreen from '../../app/(tabs)/notes';
import { LinkedFrom } from '../../src/notes/LinkedFrom';
import { NotesProvider } from '../../src/notes/NotesContext';
import { useNoteIndex } from '../../src/notes/noteIndex';
import { linkText } from '../../src/notes/noteLinks';
import { createNotesService } from '../../src/notes/notesService';
import { createRecordService } from '../../src/records/records';
import { SearchSheet } from '../../src/search/SearchSheet';
import { clearRecent } from '../../src/search/recent';
import { createMemoryStore } from '../../src/store';
import { emitShortcut } from '../../src/ui/shortcuts';

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), setParams: jest.fn() }),
  useLocalSearchParams: () => ({}),
  useFocusEffect: () => undefined,
}));
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 390, height: 844 }),
}));

beforeEach(() => clearRecent());

function BreadLinks({ id }: { id: string }) {
  return <LinkedFrom id={id} index={useNoteIndex()} onOpen={() => undefined} />;
}

test('a linked, tagged note: found by #tag in Notes, by its words in Search, and listed under Linked from', async () => {
  const store = createMemoryStore();
  const service = createNotesService(store, 'pc');
  const records = createRecordService(store);
  const bread = await service.createNote();
  await service.saveBody(bread.localId, '# Bread');
  const breadId = await service.ensureId(bread.localId);

  const soup = await service.createNote();
  await service.saveBody(soup.localId, `# Bean soup\n\nServe with ${linkText('Bread', breadId)}.`);
  await service.setTags(soup.localId, ['recipe']);

  const onOpen = jest.fn();
  await render(
    <NotesProvider value={{ store, service, records }}>
      <View testID="notes">
        <NotesScreen />
      </View>
      <BreadLinks id={breadId} />
      <SearchSheet onOpen={onOpen} />
    </NotesProvider>,
  );
  const notes = () => within(screen.getByTestId('notes'));

  // By its tag in Notes.
  await fireEvent.changeText(notes().getByPlaceholderText(/Filter/), '#recipe');
  await waitFor(() => expect(notes().queryByText('Bread')).toBeNull());
  expect(notes().getByText('Bean soup')).toBeTruthy();

  // Linked from, and still right after Bread is renamed.
  const linked = () => within(screen.getByTestId('linked-from'));
  expect(linked().getByText('Bean soup')).toBeTruthy();
  expect(linked().getByText('Serve with Bread.')).toBeTruthy();
  await act(async () => {
    await service.saveBody(bread.localId, '# Sourdough');
  });
  await waitFor(() => expect(linked().getByText('Serve with Sourdough.')).toBeTruthy());

  // By its words in Search.
  await act(async () => {
    emitShortcut('search');
  });
  await fireEvent.changeText(screen.getByLabelText('Search everything'), 'bean');
  await fireEvent(screen.getByLabelText('Search everything'), 'submitEditing');
  expect(onOpen).toHaveBeenCalledWith(`/note/${soup.localId}`);
});
