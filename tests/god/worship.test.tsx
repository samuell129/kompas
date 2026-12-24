// Stage 6 part 2: Worship, a song's Stage view, and a setlist's songs (spec 8.14).
jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  Stack: { Screen: () => null },
  useFocusEffect: (fn: () => void | (() => void)) => jest.requireActual('react').useEffect(fn, [fn]),
}));
import type { Href } from 'expo-router';
import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { GodItemScreen } from '../../src/god/GodItemScreen';
import { WorshipScreen } from '../../src/god/WorshipScreen';
import '../../src/god/worshipParts';
import { fieldsOf, withRecords, type Records } from '../tasks/fixtures';
import { linesOf, openDetail } from '../ui/rows';
import { FromMenu } from '../ui/fromMenu';

beforeEach(() => jest.useFakeTimers({ advanceTimers: true, now: new Date(2026, 11, 17, 8, 0) }));
afterEach(() => jest.useRealTimers());

const LYRICS = '## V1\n[G]Bůh je [D]láska\n\n## REF\n[C]Chválím tě, Pane\n\n## V2\nDruhá sloka';
let ids: Record<string, string> = {};
async function seed(r: Records) {
  ids = {};
  ids.buh = await r.create(
    'god/songs',
    'song',
    'Bůh je láska',
    { name: 'Bůh je láska', key: 'G', favourite: true, order: 'V1, REF, V2, REF', lang: 'cs' },
    LYRICS,
  );
  ids.past = await r.create('god/songs', 'song', 'Jsi můj pastýř', { name: 'Jsi můj pastýř', key: 'D' });
  ids.shield = await r.create('god/songs', 'song', 'Pán je můj štít', { name: 'Pán je můj štít' });
  ids.next = await r.create('god/setlists', 'setlist', 'Sobota 20. 12.', {
    name: 'Sobota 20. 12.',
    date: '2026-12-20',
    songs: [{ song: ids.buh, key: 'A' }],
  });
  ids.old = await r.create('god/setlists', 'setlist', 'Sobota 13. 12.', { name: 'Sobota 13. 12.', date: '2026-12-13' });
}

test('Worship lists songs with their keys, favourites first, and setlists with the next one marked', async () => {
  await withRecords(seed, <WorshipScreen onOpen={() => undefined} />);
  expect(screen.getByText('3 songs, 2 setlists')).toBeTruthy();
  expect(linesOf('songs')).toEqual(['Bůh je láska, favourite, key G', 'Jsi můj pastýř, key D', 'Pán je můj štít, no key']);
  expect(linesOf('next-setlist')).toEqual(['Sobota 20. 12., 20 Dec, 1 song']);
  expect(linesOf('setlists')).toEqual(['Sobota 13. 12., 13 Dec, 0 songs']);
});

test('song search ignores accents; Favourites and Without key filter', async () => {
  await withRecords(seed, <WorshipScreen onOpen={() => undefined} />);
  await fireEvent.changeText(screen.getByLabelText('Search songs'), 'stit');
  expect(linesOf('songs')).toHaveLength(1);
  await fireEvent.changeText(screen.getByLabelText('Search songs'), '');
  await fireEvent.press(screen.getByRole('button', { name: 'Favourites' }));
  expect(linesOf('songs')).toEqual(['Bůh je láska, favourite, key G']);
  await fireEvent.press(screen.getByRole('button', { name: 'Favourites' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Without key' }));
  expect(linesOf('songs')).toEqual(['Pán je můj štít, no key']);
});

test('New song asks for a title and opens it', async () => {
  const opened: Href[] = [];
  const { store } = await withRecords(seed, <WorshipScreen onOpen={(h) => opened.push(h)} />);
  await fireEvent.press(screen.getByRole('button', { name: 'New song' }));
  await fireEvent.changeText(screen.getByLabelText('Title'), 'Goodness of God');
  await fireEvent.press(screen.getByRole('button', { name: 'Create' }));
  expect((await store.getAll()).some((x) => x.path === 'god/songs/goodness-of-god.md')).toBe(true);
  expect(String(opened[0])).toMatch(/^\/god-item\//);
});

test("a song's Stage view shows the parts in the song's order, chords on or off", async () => {
  const Item = () => <GodItemScreen id={ids.buh} onBack={() => undefined} onOpen={() => undefined} />;
  await withRecords(seed, <Item />);
  await fireEvent.press(screen.getByRole('button', { name: 'Stage view' }));
  const stage = screen.getByTestId('stage-view');
  expect(within(stage).getAllByText('REF')).toHaveLength(2);
  expect(within(stage).getByText('D')).toBeTruthy();
  await fireEvent.press(within(stage).getByRole('button', { name: 'Lyrics' }));
  expect(within(stage).queryByText('D')).toBeNull();
  expect(within(stage).getAllByText('láska').length).toBeGreaterThan(0);
  await fireEvent.press(within(stage).getByRole('button', { name: 'Close Stage view' }));
  expect(screen.queryByTestId('stage-view')).toBeNull();
});

test("a setlist adds songs in order, sets each song's key, and moves and removes them", async () => {
  const Item = () => <GodItemScreen id={ids.next} onBack={() => undefined} onOpen={() => undefined} />;
  const { store } = await withRecords(seed, <Item />);
  await fireEvent.press(screen.getByRole('button', { name: 'Add a song' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Add Jsi můj pastýř' }));
  expect((await fieldsOf(store, ids.next)).songs).toEqual([
    { song: ids.buh, key: 'A' },
    { song: ids.past, key: 'D' },
  ]);
  await fireEvent.press(screen.getByRole('button', { name: 'Move Jsi můj pastýř up' }));
  expect(((await fieldsOf(store, ids.next)).songs as { song: string }[]).map((x) => x.song)).toEqual([ids.past, ids.buh]);
  await fireEvent.changeText(screen.getByLabelText('Key for Bůh je láska'), 'Bb');
  await act(async () => jest.advanceTimersByTimeAsync(600));
  expect(((await fieldsOf(store, ids.next)).songs as { key?: string }[])[1].key).toBe('Bb');
  await fireEvent.press(screen.getByRole('button', { name: 'Remove Jsi můj pastýř' }));
  expect((await fieldsOf(store, ids.next)).songs).toEqual([{ song: ids.buh, key: 'Bb' }]);
});

test('New song and New setlist sit side by side, both blue (owner, 20 Dec)', async () => {
  await withRecords(seed, <WorshipScreen onOpen={() => undefined} />);
  const row = within(screen.getByTestId('page-actions'));
  expect(row.getByRole('button', { name: 'New song' })).toBeTruthy();
  expect(row.getByRole('button', { name: 'New setlist' })).toBeTruthy();
});

test('a song shows what is filled in; the rest waits under one line, and Favourite is in the menu', async () => {
  const Item = () => (
    <>
      <GodItemScreen id={ids.buh} onBack={() => undefined} onOpen={() => undefined} />
      <FromMenu label="Favourite" />
    </>
  );
  const { store } = await withRecords(seed, <Item />);
  expect(screen.getByText('★, Key G')).toBeTruthy();
  expect(linesOf('details').slice(0, 3)).toEqual(expect.arrayContaining(['Key: G', 'Order: V1, REF, V2, REF']));
  expect(screen.queryByLabelText('Author')).toBeNull();
  await openDetail('More details');
  for (const l of ['Author', 'Style', 'Tempo', 'Time signature', 'Verse', 'Themes', 'Use', 'YouTube link', 'PDF link', 'PPTX link'])
    expect(screen.getByLabelText(l)).toBeTruthy();
  // Shown in English, saved as before.
  await fireEvent.press(screen.getByRole('button', { name: 'fast' }));
  expect((await fieldsOf(store, ids.buh)).pace).toBe('rychlá');
  await fireEvent.press(screen.getByRole('button', { name: 'Favourite' }));
  expect((await fieldsOf(store, ids.buh)).favourite).toBeUndefined();
});

test('a song is read with its chords; its text is changed after Edit', async () => {
  const Item = () => <GodItemScreen id={ids.buh} onBack={() => undefined} onOpen={() => undefined} />;
  await withRecords(seed, <Item />);
  expect(screen.queryByLabelText('Lyrics and chords')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Edit' }));
  expect(screen.getByLabelText('Lyrics and chords').props.value).toContain('[G]Bůh je [D]láska');
});

test('a key typed just before a song is moved stays with its song', async () => {
  const Item = () => <GodItemScreen id={ids.next} onBack={() => undefined} onOpen={() => undefined} />;
  const { store } = await withRecords(seed, <Item />);
  await fireEvent.press(await screen.findByRole('button', { name: 'Add a song' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Add Jsi můj pastýř' }));
  await fireEvent.changeText(screen.getByLabelText('Key for Bůh je láska'), 'Bb');
  await fireEvent.press(screen.getByRole('button', { name: 'Move Bůh je láska down' }));
  await act(async () => jest.advanceTimersByTimeAsync(600));
  expect((await fieldsOf(store, ids.next)).songs).toEqual([
    { song: ids.past, key: 'D' },
    { song: ids.buh, key: 'Bb' },
  ]);
  expect(screen.getByLabelText('Key for Jsi můj pastýř').props.value).toBe('D');
});
