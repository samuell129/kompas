import { parse, stringify } from 'yaml';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { createMemoryStore } from '../../src/store';
import { createNotesService } from '../../src/notes/notesService';
import { NotesProvider } from '../../src/notes/NotesContext';
import { mergeNote } from '../../src/sync/merge';
import { isFixedPath } from '../../src/model/paths';
import { addItem, listItems, removeItem, tickItem } from '../../src/tasks/lists';
import { ListCard } from '../../src/tasks/ListCard';

const fm = (fields: Record<string, unknown>) => `---\n${stringify(fields)}---\n`;
const fieldsOf = (text: string) => parse(/^---\r?\n([\s\S]*?)\r?\n---/.exec(text)![1]);

test('the two list files are fixed paths', () => {
  expect(isFixedPath('lists/to-buy.md')).toBe(true);
  expect(isFixedPath('lists/quick-tasks.md')).toBe(true);
  expect(isFixedPath('lists/other.md')).toBe(false);
});

test('both devices add an item to To buy offline: mergeNote keeps both', () => {
  const base = { type: 'list', name: 'To buy', ...addItem({}, 'Eggs', 'K1') };
  const local = addItem(base, 'Milk', 'K2');
  const remote = addItem(base, 'Bread', 'K3');
  const r = mergeNote(fm(base), fm(local), fm(remote));
  expect(r.ok).toBe(true);
  if (r.ok) expect(listItems(fieldsOf(r.content)).map((i) => i.text)).toEqual(['Eggs', 'Milk', 'Bread']);
});

test('one device ticks Milk while the other adds Bread: both kept', () => {
  const base = addItem(addItem({}, 'Eggs', 'K1'), 'Milk', 'K2');
  const r = mergeNote(fm(base), fm(tickItem(base, 'K2', true)), fm(addItem(base, 'Bread', 'K3')));
  expect(r.ok).toBe(true);
  if (r.ok)
    expect(listItems(fieldsOf(r.content))).toEqual([
      { key: 'K1', text: 'Eggs', done: false },
      { key: 'K3', text: 'Bread', done: false },
      { key: 'K2', text: 'Milk', done: true },
    ]);
});

test('open items come first, then done ones; untick and remove', () => {
  let f = addItem(addItem(addItem({}, 'A', 'K1'), 'B', 'K2'), 'C', 'K3');
  f = tickItem(f, 'K1', true);
  expect(listItems(f).map((i) => i.text)).toEqual(['B', 'C', 'A']);
  f = tickItem(f, 'K1', false);
  expect(f['done-K1']).toBeUndefined();
  f = removeItem(f, 'K2');
  expect(listItems(f).map((i) => i.text)).toEqual(['A', 'C']);
});

test('ListCard: typing "Milk" + Enter adds it; ticking it moves it below the open items', async () => {
  const store = createMemoryStore();
  await render(
    <NotesProvider value={{ store, service: createNotesService(store, 'pc') }}>
      <ListCard listId="to-buy" />
    </NotesProvider>,
  );
  expect(screen.getByText('To buy')).toBeTruthy();
  for (const t of ['Milk', 'Bread']) {
    await fireEvent.changeText(screen.getByLabelText('Add to To buy'), t);
    await fireEvent(screen.getByLabelText('Add to To buy'), 'submitEditing');
    await waitFor(() => expect(screen.getByRole('checkbox', { name: t })).toBeTruthy());
  }
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Milk' }));
  await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Milk' }).props.accessibilityState.checked).toBe(true));
  const names = screen.getAllByRole('checkbox').map((c) => c.props.accessibilityLabel);
  expect(names).toEqual(['Bread', 'Milk']);
  const file = (await store.getAll())[0];
  expect(file.path).toBe('lists/to-buy.md');
  await fireEvent.press(screen.getByRole('button', { name: 'Remove Bread' }));
  await waitFor(() => expect(screen.queryByRole('checkbox', { name: 'Bread' })).toBeNull());
  expect(within(screen.getByTestId('list-to-buy')).getByText('1 of 1 done')).toBeTruthy();
});

describe('removing with Undo', () => {
  beforeEach(() => jest.useFakeTimers({ advanceTimers: true }));
  afterEach(() => jest.useRealTimers());

  test('Remove shows "Milk removed, Undo"; Undo keeps Milk, otherwise it goes after 5 s', async () => {
    const store = createMemoryStore();
    await render(
      <NotesProvider value={{ store, service: createNotesService(store, 'pc') }}>
        <ListCard listId="to-buy" />
      </NotesProvider>,
    );
    for (const text of ['Milk', 'Bread']) {
      await fireEvent.changeText(screen.getByLabelText('Add to To buy'), text);
      await fireEvent(screen.getByLabelText('Add to To buy'), 'submitEditing');
      await screen.findByRole('checkbox', { name: text });
    }
    const saved = async () =>
      listItems(fieldsOf((await store.getAll()).find((r) => r.path === 'lists/to-buy.md')!.content)).map((i) => i.text);

    await fireEvent.press(screen.getByRole('button', { name: 'Remove Milk' }));
    expect(screen.getByText('Milk removed')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Undo removing Milk' }));
    expect(await screen.findByRole('checkbox', { name: 'Milk' })).toBeTruthy();
    await jest.advanceTimersByTimeAsync(6000);
    expect(await saved()).toEqual(['Milk', 'Bread']);

    await fireEvent.press(screen.getByRole('button', { name: 'Remove Bread' }));
    expect(await saved()).toEqual(['Milk', 'Bread']); // not yet
    await jest.advanceTimersByTimeAsync(5100);
    await waitFor(async () => expect(await saved()).toEqual(['Milk']));
  });
});
