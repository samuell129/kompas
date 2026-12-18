// Phase 3: the search box (Ctrl+K on the PC, the magnifier on Home).
import { act, fireEvent, screen } from '@testing-library/react-native';
import { SearchSheet } from '../../src/search/SearchSheet';
import { clearRecent } from '../../src/search/recent';
import { emitShortcut } from '../../src/ui/shortcuts';
import { withRecords, type Records } from '../tasks/fixtures';

async function seed(r: Records) {
  await r.create('tasks', 'task', 'Buy pasta', { title: 'Buy pasta and parmesan', status: 'open' });
  await r.create('food/recipes' as never, 'recipe', 'Pasta carbonara', { name: 'Pasta carbonara' }, 'Guanciale, eggs.');
  await r.create('books' as never, 'book', 'Dune', { name: 'Dune', author: 'Frank Herbert' });
}

const open = async () => {
  await act(async () => {
    emitShortcut('search');
  });
};
const type = async (text: string) => {
  await fireEvent.changeText(screen.getByLabelText('Search everything'), text);
};
const key = async (k: string) => {
  await fireEvent(screen.getByLabelText('Search everything'), 'keyPress', { nativeEvent: { key: k }, preventDefault: () => undefined });
};

beforeEach(() => clearRecent());

test('hidden until asked; then a field to type in', async () => {
  await withRecords(seed, <SearchSheet onOpen={jest.fn()} />);
  expect(screen.queryByLabelText('Search everything')).toBeNull();
  await open();
  expect(screen.getByLabelText('Search everything')).toBeTruthy();
  expect(screen.getByText('Type to search notes, tasks, projects, goals, collections and events.')).toBeTruthy();
});

test('typing shows hits grouped by kind; Enter opens the first and closes the box', async () => {
  const onOpen = jest.fn();
  await withRecords(seed, <SearchSheet onOpen={onOpen} />);
  await open();
  await type('pasta');
  expect(screen.getByText('Collections')).toBeTruthy();
  expect(screen.getByText('Tasks')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Pasta carbonara, Recipe' })).toBeTruthy();
  await fireEvent(screen.getByLabelText('Search everything'), 'submitEditing');
  expect(onOpen).toHaveBeenCalledWith(expect.stringMatching(/^\/item\//));
  expect(screen.queryByLabelText('Search everything')).toBeNull();
});

test('the arrow keys move the choice; Enter opens the chosen one', async () => {
  const onOpen = jest.fn();
  await withRecords(seed, <SearchSheet onOpen={onOpen} />);
  await open();
  await type('pasta');
  await key('ArrowDown');
  expect(screen.getByRole('button', { name: 'Buy pasta and parmesan' }).props.accessibilityState).toMatchObject({ selected: true });
  await key('ArrowUp');
  await key('ArrowDown');
  await fireEvent(screen.getByLabelText('Search everything'), 'submitEditing');
  expect(onOpen).toHaveBeenCalledWith(expect.stringMatching(/^\/task\//));
});

test('pressing a hit opens it', async () => {
  const onOpen = jest.fn();
  await withRecords(seed, <SearchSheet onOpen={onOpen} />);
  await open();
  await type('herbert');
  await fireEvent.press(screen.getByRole('button', { name: 'Dune, Book' }));
  expect(onOpen).toHaveBeenCalledWith(expect.stringMatching(/^\/item\//));
});

test('no match says so', async () => {
  await withRecords(seed, <SearchSheet onOpen={jest.fn()} />);
  await open();
  await type('zzz');
  expect(screen.getByText('Nothing matches “zzz”.')).toBeTruthy();
});

test('with nothing typed, the box lists what was last opened from it', async () => {
  await withRecords(seed, <SearchSheet onOpen={jest.fn()} />);
  await open();
  await type('dune');
  await fireEvent(screen.getByLabelText('Search everything'), 'submitEditing');
  await open();
  expect(screen.getByText('Recent')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Dune, Book' })).toBeTruthy();
});

test('Esc (the close request) closes the box', async () => {
  await withRecords(seed, <SearchSheet onOpen={jest.fn()} />);
  await open();
  await key('Escape');
  expect(screen.queryByLabelText('Search everything')).toBeNull();
});
