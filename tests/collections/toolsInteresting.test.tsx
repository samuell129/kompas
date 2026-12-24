// Stage 7 part 3: Tools (inventory 6) and Interesting (owner approved the draft's proposal, 2026-12-17).
import type { Href } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { fireEvent, screen, within } from '@testing-library/react-native';
import { InterestingScreen } from '../../src/collections/InterestingScreen';
import { ItemScreen } from '../../src/collections/ItemScreen';
import { ToolsScreen } from '../../src/collections/ToolsScreen';
import { fieldsOf, withRecords, type Records } from '../tasks/fixtures';
import { linesOf, openDetail } from '../ui/rows';

jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(() => Promise.resolve(true)) }));

let ids: Record<string, string> = {};
async function seedTools(r: Records) {
  ids = {};
  ids.ex = await r.create('tools', 'tool', 'Excalidraw', {
    name: 'Excalidraw',
    url: 'https://excalidraw.com/?utm_source=x',
    what: 'Náčrty',
    category: 'Design – apps',
    pinned: true,
  });
  ids.sp = await r.create('tools', 'tool', 'superpowers', {
    name: 'superpowers',
    what: 'Claude plugin',
    command: '/plugin install superpowers',
  });
  ids.ray = await r.create('tools', 'tool', 'Raycast', { name: 'Raycast', url: 'https://raycast.com', what: 'Spouštěč' });
}

test('Tools: count line, pinned first, To sort, a card per category with hosts and commands', async () => {
  await withRecords(seedTools, <ToolsScreen onOpen={() => undefined} />);
  expect(screen.getByText('3 tools in 2 categories')).toBeTruthy();
  expect(within(screen.getByTestId('pinned')).getByText('Excalidraw')).toBeTruthy();
  expect(within(screen.getByTestId('to-sort')).getByText('Raycast')).toBeTruthy();
  expect(linesOf('category-Claude skills')).toContain('superpowers, /plugin install superpowers, Claude plugin');
  expect(linesOf('category-Design – apps')).toContain('Excalidraw, excalidraw.com, Náčrty');
  expect(within(screen.getByTestId('sites')).getByRole('button', { name: 'Open Excalidraw' })).toBeTruthy();
  await fireEvent.press(within(screen.getByTestId('commands')).getByRole('button', { name: 'Copy /plugin install superpowers' }));
  expect(Clipboard.setStringAsync).toHaveBeenCalledWith('/plugin install superpowers');
  expect(await screen.findByText('Copied')).toBeTruthy();
});

test('search ignores accents; To sort gets a category', async () => {
  const { store } = await withRecords(seedTools, <ToolsScreen onOpen={() => undefined} />);
  await fireEvent.press(within(screen.getByTestId('to-sort')).getByRole('button', { name: 'Productivity' }));
  expect((await fieldsOf(store, ids.ray)).category).toBe('Productivity');
  await fireEvent.changeText(screen.getByLabelText('Find a tool'), 'spoustec');
  expect(screen.queryByText('Excalidraw')).toBeNull();
  expect(screen.getAllByText('Raycast').length).toBeGreaterThan(0);
});

test('a tool is pinned on its own page', async () => {
  const Item = () => <ItemScreen id={ids.sp} onBack={() => undefined} />;
  const { store } = await withRecords(seedTools, <Item />);
  await openDetail('Pinned');
  await fireEvent.press(screen.getByRole('button', { name: 'Pinned' }));
  expect((await fieldsOf(store, ids.sp)).pinned).toBe(true);
  expect(screen.getByRole('button', { name: 'Pinned: Yes' })).toBeTruthy();
});

test('Add tool from a category card has that category', async () => {
  const opened: Href[] = [];
  const { store } = await withRecords(seedTools, <ToolsScreen onOpen={(h) => opened.push(h)} />);
  await fireEvent.press(within(screen.getByTestId('category-Claude skills')).getByRole('button', { name: 'Add to Claude skills' }));
  await fireEvent.changeText(screen.getByLabelText('Name'), 'watch');
  await fireEvent.press(screen.getByRole('button', { name: 'Create' }));
  const id = (await store.getAll()).find((x) => x.path === 'tools/watch.md');
  expect(id?.content).toContain('category: Claude skills');
});

async function seedNotes(r: Records) {
  ids = {};
  ids.sleep = await r.create(
    'interesting',
    'note',
    'Proč spíme',
    { name: 'Proč spíme', group: 'Věda', labels: ['věda', 'spánek'] },
    'Cykly po 90 minutách.',
  );
  ids.lang = await r.create('interesting', 'note', 'Jak vznikla čeština', {
    name: 'Jak vznikla čeština',
    group: 'Historie',
    labels: ['historie'],
  });
  ids.loose = await r.create('interesting', 'note', 'Volná myšlenka', { name: 'Volná myšlenka' });
}

test('Interesting: groups with counts, all notes with tags; a group filters; search finds by tag', async () => {
  await withRecords(seedNotes, <InterestingScreen onOpen={() => undefined} />);
  expect(screen.getByText('3 notes in 2 groups')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Věda, 1 note' })).toBeTruthy();
  expect(screen.getByText(/#věda #spánek$/)).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Historie, 1 note' }));
  expect(linesOf('notes')).toEqual([expect.stringMatching(/^Jak vznikla čeština, Historie/)]);
  await fireEvent.press(screen.getByRole('button', { name: 'Historie, 1 note' }));
  await fireEvent.changeText(screen.getByLabelText('Search notes'), '#spanek');
  expect(linesOf('notes')).toEqual([expect.stringMatching(/^Proč spíme, Věda/)]);
});

test('+ New makes a note in the open group and opens it', async () => {
  const opened: Href[] = [];
  const { store } = await withRecords(seedNotes, <InterestingScreen onOpen={(h) => opened.push(h)} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Věda, 1 note' }));
  await fireEvent.press(screen.getByRole('button', { name: 'New item' }));
  await fireEvent.changeText(screen.getByLabelText('Title'), 'Webb');
  await fireEvent.press(screen.getByRole('button', { name: 'Create' }));
  expect(await fieldsOf(store, String(opened[0]).split('/').pop()!)).toMatchObject({ name: 'Webb', group: 'Věda' });
});
