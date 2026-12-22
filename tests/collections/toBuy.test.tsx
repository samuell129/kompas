// A recipe's ingredients to the To buy list (stage 13).
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { ItemScreen } from '../../src/collections/ItemScreen';
import { addItem, addMany, listItems, tickItem, toBuyFrom } from '../../src/tasks/lists';
import { splitFrontmatter } from '../../src/model/note';
import { clearUndo } from '../../src/ui/notice';
import { NoticeHost } from '../../src/ui/NoticeHost';
import { withRecords } from '../tasks/fixtures';

afterEach(async () => act(async () => clearUndo()));

test('what a recipe offers: no headings, nothing twice, and what is on the list already is marked', () => {
  let list = addItem({}, '2 Eggs', 'K1');
  list = tickItem(addItem(list, 'Salt', 'K2'), 'K2', true);
  expect(toBuyFrom(['Dough:', '500 g flour', ' 2 eggs ', '500 g flour', 'Salt', ''], list)).toEqual([
    { text: '500 g flour', listed: false },
    { text: '2 eggs', listed: true },
    { text: 'Salt', listed: false }, // bought last time: needed again
  ]);
});

test('many items keep their order', () => {
  const { fields, keys } = addMany({}, ['flour', 'eggs', 'milk']);
  expect(listItems(fields).map((i) => i.text)).toEqual(['flour', 'eggs', 'milk']);
  expect(new Set(keys).size).toBe(3);
});

async function openRecipe(ingredients: string[]) {
  let id = '';
  const Item = () => (
    <>
      <ItemScreen id={id} onBack={() => undefined} />
      <NoticeHost />
    </>
  );
  const { store } = await withRecords(
    async (r) => {
      id = await r.create('food/recipes', 'recipe', 'Pancakes', { name: 'Pancakes', ingredients });
    },
    <Item />,
  );
  const list = async () => {
    const f = (await store.getAll()).find((r) => r.path === 'lists/to-buy.md');
    return f ? listItems(splitFrontmatter(f.content)!.fields).map((i) => i.text) : [];
  };
  return { list };
}

test('untick what is at home, add the rest, and Undo takes them off again', async () => {
  const { list } = await openRecipe(['500 g flour', '2 eggs', 'Milk']);
  await fireEvent.press(await screen.findByRole('button', { name: 'Add to To buy' }));
  await fireEvent.press(screen.getByRole('checkbox', { name: '2 eggs' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Add 2 to To buy' }));
  await waitFor(async () => expect(await list()).toEqual(['500 g flour', 'Milk']));
  expect(screen.getByText('Added 2 to To buy')).toBeTruthy();
  expect(screen.queryByRole('checkbox', { name: 'Milk' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
  await waitFor(async () => expect(await list()).toEqual([]));
});

test('what is on the list already starts unticked', async () => {
  const { list } = await openRecipe(['Milk', 'Eggs']);
  await fireEvent.press(await screen.findByRole('button', { name: 'Add to To buy' }));
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Eggs' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Add 1 to To buy' }));
  await waitFor(async () => expect(await list()).toEqual(['Milk']));
  await fireEvent.press(screen.getByRole('button', { name: 'Add to To buy' }));
  expect(screen.getByRole('checkbox', { name: 'Milk, on the list' }).props.accessibilityState.checked).toBe(false);
  expect(screen.getByRole('button', { name: 'Add 1 to To buy' })).toBeTruthy();
});

test('a recipe without ingredients has no button', async () => {
  await openRecipe([]);
  await screen.findByLabelText('Ingredients');
  expect(screen.queryByRole('button', { name: 'Add to To buy' })).toBeNull();
});
