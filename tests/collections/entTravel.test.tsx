// Stage 7 part 2: Entertainment and Travel (inventory 2 and 3).
import type { Href } from 'expo-router';
import { fireEvent, screen, within } from '@testing-library/react-native';
import { EntertainmentScreen } from '../../src/collections/EntertainmentScreen';
import { ItemScreen } from '../../src/collections/ItemScreen';
import { TravelScreen } from '../../src/collections/TravelScreen';
import { fieldsOf, withRecords, type Records } from '../tasks/fixtures';
import { linesOf, openDetail } from '../ui/rows';

beforeEach(() => jest.useFakeTimers({ advanceTimers: true, now: new Date(2026, 11, 17, 8, 0) }));
afterEach(() => jest.useRealTimers());

let ids: Record<string, string> = {};
async function seedEnt(r: Records) {
  ids = {};
  ids.dune = await r.create('entertainment', 'item', 'Duna', {
    name: 'Duna',
    kind: 'film',
    status: 'chci vidět',
    year: 2024,
    genre: 'sci-fi, drama',
  });
  ids.bear = await r.create('entertainment', 'item', 'Medvěd', { name: 'Medvěd', kind: 'seriál', status: 'sleduji', genre: 'drama' });
  ids.kida = await r.create('entertainment', 'item', 'Kid A', {
    name: 'Kid A',
    kind: 'album',
    artist: 'Radiohead',
    status: 'chci poslechnout',
  });
  ids.pel = await r.create('entertainment', 'item', 'Pelíšky', {
    name: 'Pelíšky',
    kind: 'film',
    status: 'viděno',
    rating: 5,
    genre: 'komedie',
  });
}

test('Entertainment counts films, series and albums; the watchlist, music to listen to, numbers and genres', async () => {
  await withRecords(seedEnt, <EntertainmentScreen onOpen={() => undefined} />);
  expect(screen.getByText('2 films, 1 series, 1 album')).toBeTruthy();
  const names = (list: string) =>
    within(screen.getByTestId(list))
      .getAllByRole('link')
      .map((x) => x.props.accessibilityLabel)
      .sort();
  expect(names('list-watch')).toEqual(['Duna', 'Medvěd']);
  expect(names('list-listen')).toEqual(['Kid A']);
  expect(names('list-done')).toEqual(['Pelíšky']);
  expect(names('list-best')).toEqual(['Pelíšky']);
  expect(screen.getByLabelText('1 seen or heard')).toBeTruthy();
  expect(screen.getByLabelText('drama 2')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Music' }));
  expect(screen.queryByTestId('list-watch')).toBeNull();
  expect(screen.getByLabelText('0 listened')).toBeTruthy();
});

test('New asks the type; an album gets its artist and the listen status', async () => {
  const opened: Href[] = [];
  const { store } = await withRecords(seedEnt, <EntertainmentScreen onOpen={(h) => opened.push(h)} />);
  await fireEvent.press(screen.getByRole('button', { name: 'New title' }));
  await fireEvent.press(within(screen.getByTestId('new-sheet')).getByRole('button', { name: 'Music (album)' }));
  await fireEvent.changeText(screen.getByLabelText('Title'), 'Blue');
  await fireEvent.changeText(screen.getByLabelText('Artist (albums)'), 'Joni Mitchell');
  await fireEvent.press(screen.getByRole('button', { name: 'Create' }));
  expect(await fieldsOf(store, String(opened[0]).split('/').pop()!)).toMatchObject({
    kind: 'album',
    artist: 'Joni Mitchell',
    status: 'chci poslechnout',
  });
});

test('an item page: switching type keeps the status meaning; series have Watching', async () => {
  const Item = () => <ItemScreen id={ids.bear} onBack={() => undefined} />;
  const { store } = await withRecords(seedEnt, <Item />);
  await openDetail('Status');
  await openDetail('Type');
  expect(screen.getByRole('radio', { name: 'Watching' })).toBeTruthy();
  await fireEvent.press(screen.getByRole('radio', { name: 'Watched' }));
  expect((await fieldsOf(store, ids.bear)).status).toBe('viděno');
  await fireEvent.press(screen.getByRole('radio', { name: 'Album' }));
  expect(await fieldsOf(store, ids.bear)).toMatchObject({ kind: 'album', status: 'poslechnuto' });
  expect(await screen.findByLabelText('Favourite tracks')).toBeTruthy();
  expect(screen.queryByRole('radio', { name: 'Watching' })).toBeNull();
});

async function seedTravel(r: Records) {
  ids = {};
  ids.boubin = await r.create('travel/places', 'place', 'Boubín', {
    name: 'Boubín',
    region: 'ŠUMAVA',
    kind: 'příroda',
    gps: '48.99, 13.82',
    visited: '2026-08-14',
    rating: 5,
  });
  ids.lipno = await r.create('travel/places', 'place', 'Lipno', {
    name: 'Lipno',
    region: 'ŠUMAVA',
    kind: 'ubytování',
    gps: '48.63, 14.16',
  });
  ids.praded = await r.create('travel/places', 'place', 'Praděd', { name: 'Praděd', region: 'JESENÍKY', kind: 'výhled' });
}

test('Travel shows regions with visits, the drawn map with pins, want to go and best rated', async () => {
  await withRecords(seedTravel, <TravelScreen onOpen={() => undefined} />);
  expect(screen.getByText('3 places, 1 visited')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Šumava, 2 places, 1 visited' })).toBeTruthy();
  const map = screen.getByTestId('travel-map');
  expect(within(map).getByLabelText('Boubín, visited')).toBeTruthy();
  expect(within(map).getByLabelText('Lipno')).toBeTruthy();
  expect(screen.getByText('1 without GPS')).toBeTruthy();
  expect(linesOf('want-to-go')).toEqual(['Praděd, Jeseníky, viewpoint', 'Lipno, Šumava, stay']);
  await fireEvent.press(screen.getByRole('button', { name: 'Viewpoint' }));
  expect(linesOf('want-to-go')).toEqual(['Praděd, Jeseníky, viewpoint']);
});

test('a region page shows only its places; New place there gets the region', async () => {
  const opened: Href[] = [];
  const { store } = await withRecords(seedTravel, <TravelScreen region="ŠUMAVA" onOpen={(h) => opened.push(h)} />);
  expect(screen.getByText('2 places, 1 visited')).toBeTruthy();
  expect(screen.queryByText('Praděd')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'New place' }));
  await fireEvent.changeText(screen.getByLabelText('Place'), 'Kvilda');
  await fireEvent.press(screen.getByRole('button', { name: 'Create' }));
  expect(await fieldsOf(store, String(opened[0]).split('/').pop()!)).toMatchObject({ name: 'Kvilda', region: 'ŠUMAVA' });
});

test('a place page: Visited writes today, Want to go clears it; GPS offers Mapy.cz', async () => {
  const Item = () => <ItemScreen id={ids.lipno} onBack={() => undefined} />;
  const { store } = await withRecords(seedTravel, <Item />);
  expect(screen.getByRole('button', { name: 'Mapy.cz ↗' })).toBeTruthy();
  await openDetail('Status');
  await fireEvent.press(screen.getByRole('radio', { name: 'Visited' }));
  expect((await fieldsOf(store, ids.lipno)).visited).toBe('2026-12-17');
  await fireEvent.press(screen.getByRole('radio', { name: 'Want to go' }));
  expect((await fieldsOf(store, ids.lipno)).visited).toBeUndefined();
  await openDetail('Type');
  await fireEvent.press(screen.getByRole('button', { name: 'Viewpoint' }));
  expect((await fieldsOf(store, ids.lipno)).kind).toBe('výhled');
});
