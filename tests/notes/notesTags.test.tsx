// Finding notes by tag in Notes (owner's pick A, 17 Dec, docs/mockups/note-tags.png): a row of tag
// filters above the list, and #tag in the filter field.
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import NotesScreen from '../../app/(tabs)/notes';
import { NotesProvider } from '../../src/notes/NotesContext';
import { createNotesService } from '../../src/notes/notesService';
import { createMemoryStore } from '../../src/store';

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), setParams: jest.fn() }),
  useLocalSearchParams: () => ({}),
  useFocusEffect: () => undefined,
}));
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 390, height: 844 }),
}));

async function open() {
  const store = createMemoryStore();
  const service = createNotesService(store, 'pc');
  for (const [title, tags] of [
    ['Bean soup', ['recipe', 'soup']],
    ['Bread', ['recipe']],
    ['Trip to Prague', ['travel']],
    ['Shopping', []],
  ] as const) {
    const r = await service.createNote();
    await service.saveBody(r.localId, `# ${title}`);
    await service.setTags(r.localId, [...tags]);
  }
  await render(
    <NotesProvider value={{ store, service }}>
      <NotesScreen />
    </NotesProvider>,
  );
  await waitFor(() => expect(screen.getByText('Shopping')).toBeTruthy());
}

const titles = () => ['Bean soup', 'Bread', 'Trip to Prague', 'Shopping'].filter((x) => screen.queryByText(x));

test('tag filters above the list, most used first; picking one shows only its notes, again shows all', async () => {
  await open();
  const row = screen.getByTestId('tag-filters');
  expect(
    within(row)
      .getAllByRole('button')
      .map((b) => b.props.accessibilityLabel),
  ).toEqual(['Only #recipe', 'Only #soup', 'Only #travel']);
  await fireEvent.press(within(row).getByLabelText('Only #recipe'));
  expect(titles()).toEqual(['Bean soup', 'Bread']);
  await fireEvent.press(within(row).getByLabelText('Only #recipe'));
  expect(titles()).toHaveLength(4);
});

test('#tag in the filter field picks notes by tag; other words still match titles', async () => {
  await open();
  await fireEvent.changeText(screen.getByLabelText('Filter titles or #tags'), '#recipe');
  expect(titles()).toEqual(['Bean soup', 'Bread']);
  await fireEvent.changeText(screen.getByLabelText('Filter titles or #tags'), '#recipe bre');
  expect(titles()).toEqual(['Bread']);
});

test('Bookmarked notes: a ★ filter first in the row, and a ★ on the row', async () => {
  const store = createMemoryStore();
  const service = createNotesService(store, 'pc');
  for (const title of ['Week plan', 'Groceries']) {
    const r = await service.createNote();
    await service.saveBody(r.localId, `# ${title}`);
    if (title === 'Week plan') await service.setFields(r.localId, { bookmark: true });
  }
  await render(
    <NotesProvider value={{ store, service }}>
      <NotesScreen />
    </NotesProvider>,
  );
  await waitFor(() => expect(screen.getByText('Groceries')).toBeTruthy());
  const row = screen.getByTestId('tag-filters');
  expect(within(row).getAllByRole('button')[0].props.accessibilityLabel).toBe('Only bookmarked');
  await fireEvent.press(within(row).getByLabelText('Only bookmarked'));
  expect(screen.queryByText('Groceries')).toBeNull();
  expect(screen.getByText(/^★ · /)).toBeTruthy();
});
