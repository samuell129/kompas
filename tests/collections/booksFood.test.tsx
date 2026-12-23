// Stage 7 part 1: Books and Food, their item pages (inventory 1 and 5).
import type { Href } from 'expo-router';
import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { BooksScreen } from '../../src/collections/BooksScreen';
import { FoodScreen } from '../../src/collections/FoodScreen';
import { ItemScreen } from '../../src/collections/ItemScreen';
import { fieldsOf, withRecords, type Records } from '../tasks/fixtures';

beforeEach(() => jest.useFakeTimers({ advanceTimers: true, now: new Date(2026, 11, 17, 8, 0) }));
afterEach(() => jest.useRealTimers());

let ids: Record<string, string> = {};
async function seedBooks(r: Records) {
  ids = {};
  ids.atomic = await r.create('books', 'book', 'Atomové návyky', {
    name: 'Atomové návyky',
    author: 'James Clear',
    status: 'čtu',
    started: '2026-12-02',
    quotes: ['Padáte na úroveň svých systémů.'],
    practice: [
      { text: 'Ráno 2 minuty', done: false },
      { text: 'Tracker na lednici', done: true },
    ],
  });
  ids.ess = await r.create('books', 'book', 'Esencialismus', {
    name: 'Esencialismus',
    status: 'přečteno',
    started: '2026-11-01',
    finished: '2026-11-28',
    rating: 5,
  });
  ids.old = await r.create('books', 'book', 'Malý princ', { name: 'Malý princ', status: 'přečteno', finished: '2025-06-01', rating: 3 });
  ids.sap = await r.create('books', 'book', 'Sapiens', { name: 'Sapiens', author: 'Harari', status: 'chci číst' });
}

test('Books shows the count line, reading now with its days, this year’s numbers and the want-to-read covers', async () => {
  await withRecords(seedBooks, <BooksScreen onOpen={() => undefined} />);
  expect(screen.getByText('1 reading, 1 read in 2026, 1 on the list')).toBeTruthy();
  expect(within(screen.getByTestId('reading-now')).getByText('Started 2 Dec, 15 days')).toBeTruthy();
  expect(screen.getByLabelText('4,0 average rating')).toBeTruthy();
  expect(within(screen.getByTestId('want-to-read')).getByRole('link', { name: 'Sapiens' })).toBeTruthy();
  expect(screen.getByText('„Padáte na úroveň svých systémů.“')).toBeTruthy();
});

test('To put into practice lists open items from every book and ticks them in the book', async () => {
  const { store } = await withRecords(seedBooks, <BooksScreen onOpen={() => undefined} />);
  const card = screen.getByTestId('practice');
  expect(within(card).queryByText('Tracker na lednici')).toBeNull();
  await fireEvent.press(within(card).getByRole('checkbox', { name: 'Ráno 2 minuty' }));
  expect((await fieldsOf(store, ids.atomic)).practice).toEqual([
    { text: 'Ráno 2 minuty', done: true },
    { text: 'Tracker na lednici', done: true },
  ]);
});

test('All books filters by status; New book makes a reading book with its chapters and opens it', async () => {
  const opened: Href[] = [];
  const { store } = await withRecords(seedBooks, <BooksScreen onOpen={(h) => opened.push(h)} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Read' }));
  const all = screen.getByTestId('all-books');
  expect(
    within(all)
      .getAllByRole('link')
      .map((x) => x.props.accessibilityLabel),
  ).toEqual(['Esencialismus', 'Malý princ']);
  await fireEvent.press(screen.getByRole('button', { name: 'New book' }));
  await fireEvent.changeText(screen.getByLabelText('Title'), 'Hluboká práce');
  await fireEvent.changeText(screen.getByLabelText('Chapters'), '3');
  await fireEvent.press(screen.getByRole('button', { name: 'Reading now' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Create' }));
  const made = (await store.getAll()).find((x) => x.path === 'books/hluboka-prace.md');
  expect(made?.content).toContain('status: čtu');
  expect(made?.content).toMatch(/started: '?2026-12-17/);
  expect((made?.content.match(/- \{\}/g) ?? []).length).toBe(3);
  expect(String(opened[0])).toMatch(/^\/item\//);
});

test('a book page: choosing Read fills Finished and counts the days; stars and chapters save', async () => {
  const Item = () => <ItemScreen id={ids.atomic} onBack={() => undefined} />;
  const { store } = await withRecords(seedBooks, <Item />);
  expect(screen.getByText('Reading for 15 days')).toBeTruthy();
  await fireEvent.press(screen.getByRole('radio', { name: 'Read' }));
  expect(await fieldsOf(store, ids.atomic)).toMatchObject({ status: 'přečteno', finished: '2026-12-17' });
  expect(await screen.findByText('Read in 15 days')).toBeTruthy();
  await fireEvent.press(screen.getByRole('radio', { name: '4 stars' }));
  expect((await fieldsOf(store, ids.atomic)).rating).toBe(4);
  await fireEvent.press(screen.getByRole('button', { name: 'Add chapter' }));
  await fireEvent.changeText(screen.getByLabelText('Chapter 1 name'), 'Síla návyků');
  await act(async () => jest.advanceTimersByTimeAsync(600));
  expect((await fieldsOf(store, ids.atomic)).chapters).toEqual([{ name: 'Síla návyků' }]);
  await fireEvent.changeText(screen.getByLabelText('Key ideas'), 'Systémy\nIdentita');
  await act(async () => jest.advanceTimersByTimeAsync(600));
  expect((await fieldsOf(store, ids.atomic)).keyIdeas).toEqual(['Systémy', 'Identita']);
});

async function seedFood(r: Records) {
  ids = {};
  ids.liv = await r.create('food/recipes', 'recipe', 'Lívance', {
    name: 'Lívance',
    time: '25 min',
    difficulty: 'Snadné',
    servings: 4,
    categories: ['breakfast'],
  });
  ids.svi = await r.create('food/recipes', 'recipe', 'Svíčková', {
    name: 'Svíčková',
    time: '3 h',
    difficulty: 'Náročné',
    categories: ['traditional'],
  });
  ids.sal = await r.create('food/recipes', 'recipe', 'Salát', { name: 'Salát', time: '15', categories: ['Kristina', 'lunch'] });
  ids.tip = await r.create('food/tips', 'tip', 'Cibule bez slz', { name: 'Cibule bez slz' }, 'Vychlaď ji.');
}

test('Food shows counts, category chips in order, recipe cards, Ready in 30 minutes and difficulty', async () => {
  await withRecords(seedFood, <FoodScreen onOpen={() => undefined} />);
  expect(screen.getByText('3 recipes, 1 tip, 2 ready in 30 minutes')).toBeTruthy();
  const chips = screen.getAllByRole('button').map((b) => b.props.accessibilityLabel);
  expect(chips.slice(chips.indexOf('All'), chips.indexOf('All') + 5)).toEqual(['All', 'Breakfast', 'Lunch', 'Traditional', 'Kristina']);
  expect(within(screen.getByTestId('recipes')).getByText('25 min, Easy, 4 servings')).toBeTruthy();
  expect(
    within(screen.getByTestId('quick'))
      .getAllByRole('link')
      .map((x) => x.props.accessibilityLabel),
  ).toEqual(['Salát', 'Lívance']);
  expect(screen.getByLabelText('Hard 1')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Traditional' }));
  expect(
    within(screen.getByTestId('recipes'))
      .getAllByRole('link')
      .map((x) => x.props.accessibilityLabel),
  ).toEqual(['Svíčková']);
});

test('a recipe without a photo has a quiet cover, one with a photo shows it', async () => {
  await withRecords(
    async (r) => {
      await r.create('food/recipes', 'recipe', 'Toast', { name: 'Toast' });
      await r.create('food/recipes', 'recipe', 'Soup', { name: 'Soup', cover: 'https://example.com/soup.jpg' });
    },
    <FoodScreen onOpen={() => undefined} />,
  );
  const cards = within(screen.getByTestId('recipes'));
  expect(within(cards.getByRole('link', { name: 'Toast' })).getByTestId('no-photo')).toBeTruthy();
  expect(within(cards.getByRole('link', { name: 'Soup' })).queryByTestId('no-photo')).toBeNull();
});

test('New recipe with categories, and New tip with its text', async () => {
  const opened: Href[] = [];
  const { store } = await withRecords(seedFood, <FoodScreen onOpen={(h) => opened.push(h)} />);
  await fireEvent.press(screen.getByRole('button', { name: 'New recipe' }));
  await fireEvent.changeText(screen.getByLabelText('Name'), 'Bolognese');
  await fireEvent.press(within(screen.getByTestId('new-sheet')).getByRole('button', { name: 'sauce' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Create' }));
  expect(await fieldsOf(store, String(opened[0]).split('/').pop()!)).toMatchObject({ name: 'Bolognese', categories: ['sauce'] });
  await fireEvent.press(screen.getByRole('button', { name: 'New tip' }));
  await fireEvent.changeText(screen.getByLabelText('Tip'), 'Ostrý nůž');
  await fireEvent.changeText(screen.getByLabelText('How it works'), 'Brousek.');
  await fireEvent.press(screen.getByRole('button', { name: 'Create' }));
  expect((await store.getAll()).find((x) => x.path === 'food/tips/ostry-nuz.md')?.content).toContain('Brousek.');
});

test('a recipe page: difficulty, categories, steps numbered for you, Open for the original', async () => {
  const Item = () => <ItemScreen id={ids.liv} onBack={() => undefined} />;
  const { store } = await withRecords(seedFood, <Item />);
  expect(screen.getByText('Recipe, 25 min')).toBeTruthy();
  await fireEvent.press(screen.getByRole('radio', { name: 'Střední' }));
  expect((await fieldsOf(store, ids.liv)).difficulty).toBe('Střední');
  await fireEvent.press(screen.getByRole('button', { name: 'dessert' }));
  expect((await fieldsOf(store, ids.liv)).categories).toEqual(['breakfast', 'dessert']);
  await fireEvent.changeText(screen.getByLabelText('Steps'), '1. Rozmíchej\nPeč');
  await fireEvent.changeText(screen.getByLabelText('Original recipe'), 'https://recepty.cz/livance');
  await act(async () => jest.advanceTimersByTimeAsync(600));
  expect(await fieldsOf(store, ids.liv)).toMatchObject({ steps: ['Rozmíchej', 'Peč'], link: 'https://recepty.cz/livance' });
  expect(screen.getByRole('button', { name: 'Open ↗' })).toBeTruthy();
});

test("Books' page menu: Show picks which books All books lists, and New book… opens the new-book sheet", async () => {
  const { PageMenu } = require('../../src/ui/PageMenu');
  await withRecords(
    seedBooks,
    <>
      <BooksScreen onOpen={() => undefined} />
      <PageMenu />
    </>,
  );
  await fireEvent.press(screen.getByLabelText('Page options'));
  expect(screen.getAllByText('Books').length).toBeGreaterThan(1); // the page's name, and the menu's group for it
  await fireEvent.press(screen.getByRole('menuitem', { name: 'Show' }));
  await fireEvent.press(screen.getByRole('menuitem', { name: 'Want to read' }));
  expect(
    within(screen.getByTestId('all-books'))
      .getAllByRole('link')
      .map((x) => x.props.accessibilityLabel),
  ).toEqual(['Sapiens']);
  await fireEvent.press(screen.getByLabelText('Page options'));
  await fireEvent.press(screen.getByRole('menuitem', { name: 'New book…' }));
  expect(screen.getByTestId('new-sheet')).toBeTruthy();
});

test('an empty Food page offers Add a recipe and Add a tip in its cards', async () => {
  await withRecords(async () => undefined, <FoodScreen onOpen={() => undefined} />);
  expect(screen.getByRole('button', { name: 'Add a recipe' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Add a tip' })).toBeTruthy();
});

test('Books with no books shows no counts, only how to begin', async () => {
  await withRecords(async () => undefined, <BooksScreen onOpen={() => undefined} />);
  expect(screen.queryByText('read this year')).toBeNull();
  expect(screen.getByText('Counts show here once you add a book.')).toBeTruthy();
});

test('recipe categories are yours: add one, remove one; New recipe and the recipe page offer the new list', async () => {
  const { store } = await withRecords(seedFood, <FoodScreen onOpen={() => undefined} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Categories' }));
  await fireEvent.changeText(screen.getByLabelText('New category'), 'soup');
  await fireEvent(screen.getByLabelText('New category'), 'submitEditing');
  await fireEvent.press(screen.getByRole('button', { name: 'Remove Kristina' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
  await act(async () => jest.advanceTimersByTimeAsync(300));
  const { createSettingsService } = jest.requireActual('../../src/settings/sharedSettings');
  const saved = (await createSettingsService(store).get()).foodCategories;
  expect(saved).toContain('soup');
  expect(saved).not.toContain('Kristina');
  await fireEvent.press(screen.getByRole('button', { name: 'New recipe' }));
  const sheet = within(screen.getByTestId('new-sheet'));
  expect(sheet.getByRole('button', { name: 'soup' })).toBeTruthy();
  expect(sheet.queryByRole('button', { name: 'Kristina' })).toBeNull();
});

test('a collection page has a Home button under its title', async () => {
  await withRecords(seedFood, <FoodScreen onOpen={() => undefined} />);
  expect(screen.getByRole('button', { name: 'Home' })).toBeTruthy();
});

test('a web address typed in a recipe’s notes shows under them as a link', async () => {
  const Item = () => <ItemScreen id={ids.liv} onBack={() => undefined} />;
  await withRecords(seedFood, <Item />);
  await fireEvent.changeText(screen.getByLabelText('Notes'), 'Video: https://youtu.be/abc');
  expect(screen.getByRole('link', { name: 'Open youtu.be/abc' })).toBeTruthy();
});
