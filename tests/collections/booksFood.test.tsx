// Stage 7 part 1: Books and Food, their item pages (inventory 1 and 5).
import type { Href } from 'expo-router';
import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { BooksScreen } from '../../src/collections/BooksScreen';
import { FoodScreen } from '../../src/collections/FoodScreen';
import { ItemScreen } from '../../src/collections/ItemScreen';
import { fieldsOf, withRecords, type Records } from '../tasks/fixtures';
import { linesOf, openDetail } from '../ui/rows';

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

test('Books shows the count line, reading now with its days, this year’s numbers and what to read next', async () => {
  await withRecords(seedBooks, <BooksScreen onOpen={() => undefined} />);
  expect(screen.getByText('1 read in 2026, 4,0 stars on average')).toBeTruthy();
  expect(linesOf('reading-now')).toEqual(['Atomové návyky, James Clear, started 2 Dec, 15 days']);
  expect(screen.getByLabelText('4,0 average rating')).toBeTruthy();
  expect(linesOf('want-to-read')).toEqual(['Sapiens, Harari']);
  expect(linesOf('finished')).toEqual(['Esencialismus, 5 stars']);
  expect(linesOf('read-before')).toEqual(['Malý princ, 3 stars']);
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

test('The books are filtered by status and found by author; New book makes a reading book with its chapters and opens it', async () => {
  const opened: Href[] = [];
  const { store } = await withRecords(seedBooks, <BooksScreen onOpen={(h) => opened.push(h)} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Read' }));
  expect([...linesOf('finished'), ...linesOf('read-before')]).toEqual(['Esencialismus, 5 stars', 'Malý princ, 3 stars']);
  expect(screen.queryByTestId('reading-now')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'All' }));
  await fireEvent.changeText(screen.getByLabelText('Search books'), 'hárari');
  expect(linesOf('want-to-read')).toEqual(['Sapiens, Harari']);
  expect(screen.queryByTestId('finished')).toBeNull();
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
  expect(screen.getByText('James Clear, reading for 15 days')).toBeTruthy();
  await openDetail('Status');
  await fireEvent.press(screen.getByRole('radio', { name: 'Read' }));
  expect(await fieldsOf(store, ids.atomic)).toMatchObject({ status: 'přečteno', finished: '2026-12-17' });
  expect(await screen.findByText('James Clear, read in 15 days')).toBeTruthy();
  await openDetail('Rating');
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
  expect(screen.getByText('3 recipes, 2 ready in 30 minutes')).toBeTruthy();
  const chips = screen.getAllByRole('button').map((b) => b.props.accessibilityLabel);
  expect(chips.slice(chips.indexOf('All'), chips.indexOf('All') + 5)).toEqual(['All', 'Breakfast', 'Lunch', 'Traditional', 'Kristina']);
  expect(linesOf('recipes')).toContain('Lívance, 25 min, easy, breakfast');
  expect(linesOf('quick')).toEqual(['Salát, 15 min', 'Lívance, 25 min']);
  expect(screen.getByLabelText('Hard 1')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Traditional' }));
  expect(linesOf('recipes')).toEqual(['Svíčková, 3 h, hard, traditional']);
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
  expect(within(cards.getByRole('button', { name: 'Toast' })).getByTestId('no-photo')).toBeTruthy();
  expect(within(cards.getByRole('button', { name: 'Soup' })).queryByTestId('no-photo')).toBeNull();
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
  expect(screen.getByText('25 min, 4 servings, easy, breakfast')).toBeTruthy();
  // Nothing to cook from yet: it opens for writing.
  await openDetail('Difficulty');
  await fireEvent.press(screen.getByRole('radio', { name: 'Medium' }));
  expect((await fieldsOf(store, ids.liv)).difficulty).toBe('Střední');
  await openDetail('Categories');
  await fireEvent.press(screen.getByRole('button', { name: 'dessert' }));
  expect((await fieldsOf(store, ids.liv)).categories).toEqual(['breakfast', 'dessert']);
  await fireEvent.changeText(screen.getByLabelText('Steps'), '1. Rozmíchej\nPeč');
  await openDetail('More details');
  await fireEvent.changeText(screen.getByLabelText('Original recipe'), 'https://recepty.cz/livance');
  await act(async () => jest.advanceTimersByTimeAsync(600));
  expect(await fieldsOf(store, ids.liv)).toMatchObject({ steps: ['Rozmíchej', 'Peč'], link: 'https://recepty.cz/livance' });
  expect(screen.getByRole('button', { name: 'Open ↗' })).toBeTruthy();
});

test('a recipe with something in it opens for reading, with its steps numbered; Edit changes it', async () => {
  let id = '';
  const Item = () => <ItemScreen id={id} onBack={() => undefined} />;
  await withRecords(
    async (r) => {
      id = await r.create('food/recipes', 'recipe', 'Soup', { name: 'Soup', ingredients: ['1 onion'], steps: ['Chop', 'Boil'] });
    },
    <Item />,
  );
  expect(screen.getByText('1 onion')).toBeTruthy();
  expect(screen.getByText('2')).toBeTruthy();
  expect(screen.queryByLabelText('Steps')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Edit' }));
  expect(screen.getByLabelText('Steps').props.value).toBe('1. Chop\n2. Boil');
  await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
  expect(screen.queryByLabelText('Steps')).toBeNull();
});

test('a recipe whose difficulty was typed in English shows it in its line too', async () => {
  let id = '';
  const Item = () => <ItemScreen id={id} onBack={() => undefined} />;
  await withRecords(
    async (r) => {
      id = await r.create('food/recipes', 'recipe', 'Soup', { name: 'Soup', difficulty: 'hard' });
    },
    <Item />,
  );
  expect(screen.getByRole('button', { name: 'Difficulty: Hard' })).toBeTruthy();
});

test('an empty Food page says what it is for and offers the first recipe', async () => {
  await withRecords(async () => undefined, <FoodScreen onOpen={() => undefined} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Add a recipe' }));
  expect(screen.getByTestId('new-sheet')).toBeTruthy();
});

test('Books with no books shows no counts, only how to begin', async () => {
  await withRecords(async () => undefined, <BooksScreen onOpen={() => undefined} />);
  expect(screen.queryByText('read this year')).toBeNull();
  expect(screen.getByRole('button', { name: 'Add a book' })).toBeTruthy();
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
