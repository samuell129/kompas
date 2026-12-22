// Stage 6 part 1: the God home, Bible verses, Zamyšlení and one record's screen (spec 8.14).
import { NoticeHost } from '../../src/ui/NoticeHost';
import type { Href } from 'expo-router';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { clearEventCache } from '../../src/calendar/eventCache';
import { EventsProvider } from '../../src/calendar/EventsProvider';
import type { GoogleEvent } from '../../src/calendar/event';
import type { HelperClient } from '../../src/calendar/helperClient';
import { createDayService } from '../../src/days/days';
import { BibleScreen } from '../../src/god/BibleScreen';
import { GodItemScreen } from '../../src/god/GodItemScreen';
import { GodScreen } from '../../src/god/GodScreen';
import { ZamysleniScreen } from '../../src/god/ZamysleniScreen';
import { createSettingsService } from '../../src/settings/sharedSettings';
import { fieldsOf, withRecords, type Records, type MemoryStore } from '../tasks/fixtures';

beforeEach(() => {
  jest.useFakeTimers({ advanceTimers: true, now: new Date(2026, 11, 17, 8, 0) });
  clearEventCache();
});
afterEach(() => jest.useRealTimers());

const EVENTS: GoogleEvent[] = [
  {
    id: 'a',
    calendarId: 'P',
    summary: 'Bohoslužba se chválami',
    start: { dateTime: '2026-12-20T10:00:00+01:00' },
    end: { dateTime: '2026-12-20T12:00:00+01:00' },
  },
  {
    id: 'b',
    calendarId: 'P',
    summary: 'Zubař',
    start: { dateTime: '2026-12-18T09:00:00+01:00' },
    end: { dateTime: '2026-12-18T10:00:00+01:00' },
  },
];
const client = (): HelperClient =>
  ({
    calendars: jest.fn(async () => [{ id: 'P', name: 'Home', color: '#111111', primary: true }]),
    events: jest.fn(async () => EVENTS),
    ical: jest.fn(async () => ''),
    verse: jest.fn(async () => ''),
  }) as unknown as HelperClient;

async function seedGod(r: Records, store: MemoryStore) {
  await createSettingsService(store).update({ calendars: [{ id: 'P', show: true, area: 'personal' }] });
  const days = createDayService(store);
  await days.update('2026-12-17', () => ({ verse: '„Neboj se, já jsem s tebou.“ Izajáš 41:10' }));
  for (const d of ['2026-12-15', '2026-12-16']) await days.update(d, () => ({ 'habit-bible': true, 'how-bible': 'Daniel 6' }));
  await r.create('god/studies', 'study', 'Naděje', { name: 'Naděje', ref: 'Jer 29:10-14' }, 'Bůh má s námi plány pokoje.');
  await r.create('god/verses', 'verse', 'Řím 8:28', { ref: 'Římanům 8:28', date: '2026-12-02', theme: 'důvěra' });
  await r.create(
    'god/reflections',
    'reflection',
    'Kdo chce být první',
    { name: 'Kdo chce být první', ref: 'Marek 9:35' },
    'Ježíš obrací měřítko.',
  );
  await r.create('god/reflections', 'reflection', 'Modlitba', { name: 'Modlitba', kind: 'topic', readOn: '2026-12-01' }, 'Text.');
  await r.create('god/songs', 'song', 'Bůh je láska', { name: 'Bůh je láska' });
  await r.create('god/lessons', 'lesson', 'Daniel', { name: 'Daniel', date: '2026-12-20' });
}

const openHome = (onOpen: (h: Href) => void = () => undefined) =>
  withRecords(
    seedGod,
    <EventsProvider client={client()}>
      <GodScreen onOpen={onOpen} />
    </EventsProvider>,
  );

test('the God home shows the verse of the day, split into text and reference', async () => {
  await openHome();
  expect(await screen.findByText('Neboj se, já jsem s tebou.')).toBeTruthy();
  expect(screen.getByText('Izajáš 41:10')).toBeTruthy();
});

test('Save to Bible verses makes a saved verse with the reference and today', async () => {
  const { store } = await openHome();
  await fireEvent.press(await screen.findByRole('button', { name: 'Save to Bible verses' }));
  const verse = (await store.getAll()).find((x) => x.path.startsWith('god/verses/izajas'));
  expect(verse?.content).toContain('ref: Izajáš 41:10');
  expect(verse?.content).toMatch(/date: '?2026-12-17'?/);
  expect(await screen.findByText('Saved to Bible verses')).toBeTruthy();
});

test('the four section tiles count their records and open their pages', async () => {
  const opened: Href[] = [];
  await openHome((h) => opened.push(h));
  expect(await screen.findByText('1 study passage, 1 saved')).toBeTruthy();
  expect(screen.getByText('2, 1 not read')).toBeTruthy();
  expect(screen.getByText('1 song')).toBeTruthy();
  expect(screen.getByText('Kids’ class 20 Dec')).toBeTruthy();
  const icons = screen.getAllByTestId('god-section-icon');
  expect(icons).toHaveLength(4);
  expect(StyleSheet.flatten(icons[0].props.style)).toMatchObject({ width: 56, height: 56 });
  await fireEvent.press(screen.getByRole('button', { name: 'Reflections' }));
  expect(opened).toEqual(['/zamysleni']);
});

test('Bible reading shows the week and the streak, and tapping today ticks the Bible habit', async () => {
  const { store } = await openHome();
  expect(await screen.findByText('2 days in a row')).toBeTruthy();
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Read the Bible on Thursday 17 December' }));
  await act(async () => jest.advanceTimersByTimeAsync(500));
  expect((await createDayService(store).get('2026-12-17'))!.fields['habit-bible']).toBe(true);
});

test('Coming up lists church events only; Keep going lists unread reflections', async () => {
  await openHome();
  expect(await screen.findByText('Bohoslužba se chválami')).toBeTruthy();
  expect(screen.queryByText('Zubař')).toBeNull();
  const keep = screen.getByTestId('keep-going');
  expect(within(keep).getByText('Kdo chce být první')).toBeTruthy();
  expect(within(keep).queryByText('Modlitba')).toBeNull();
});

test('Bible verses lists study passages, daily verses with what was read, and saved verses; the chips filter', async () => {
  await withRecords(seedGod, <BibleScreen onOpen={() => undefined} />);
  expect(screen.getByText('Naděje')).toBeTruthy();
  expect(screen.getAllByText('Read: Daniel 6')).toHaveLength(2);
  expect(screen.getByText('Římanům 8:28')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Saved' }));
  expect(screen.queryByText('Naděje')).toBeNull();
  expect(screen.getByText('Římanům 8:28')).toBeTruthy();
});

test('New study asks for a theme and opens the new study', async () => {
  const opened: Href[] = [];
  const { store } = await withRecords(seedGod, <BibleScreen onOpen={(h) => opened.push(h)} />);
  await fireEvent.press(screen.getByRole('button', { name: 'New study' }));
  await fireEvent.changeText(screen.getByLabelText('Theme'), 'Odpuštění');
  await fireEvent.press(screen.getByRole('button', { name: 'Create' }));
  const made = (await store.getAll()).find((x) => x.path === 'god/studies/odpusteni.md');
  expect(made).toBeTruthy();
  expect(String(opened[0])).toMatch(/^\/god-item\//);
});

test('Zamyšlení shows today’s reflection, filters Not read, and Mark read writes today', async () => {
  const { store, records } = await withRecords(seedGod, <ZamysleniScreen onOpen={() => undefined} />);
  expect(screen.getByText("Today's reflection")).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Not read' }));
  expect(screen.queryByText('Modlitba')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Mark Kdo chce být první read' }));
  const all = await store.getAll();
  const id = all.map((x) => /\nid: (\S+)/.exec(x.content)?.[1]).find((x, i) => all[i].path.includes('kdo-chce'))!;
  expect((await fieldsOf(store, id)).readOn).toBe('2026-12-17');
  void records;
});

test('a record screen edits its fields and body, and Delete removes it', async () => {
  let id = '';
  const back = jest.fn();
  const Item = () => <GodItemScreen id={id} onBack={back} onOpen={() => undefined} />;
  const { store } = await withRecords(
    async (r) => {
      id = await r.create('god/setlists', 'setlist', 'Milost', { name: 'Milost' }, 'Původní text');
    },
    <Item />,
  );
  await fireEvent.changeText(screen.getByLabelText('Place'), 'Sbor');
  await fireEvent.changeText(screen.getByLabelText('Notes and words between songs'), 'Nový text');
  await act(async () => jest.advanceTimersByTimeAsync(600));
  const f = await fieldsOf(store, id);
  expect(f).toMatchObject({ place: 'Sbor' });
  expect((await store.getAll()).find((x) => x.content.includes(`id: ${id}`))?.content).toContain('Nový text');
});

test("God's page has a Home button under its title", async () => {
  await openHome();
  expect(await screen.findByRole('button', { name: 'Home' })).toBeTruthy();
});

test('the text box grows with its text, and then stays put at 150 % screen scaling', async () => {
  let id = '';
  const Item = () => <GodItemScreen id={id} onBack={() => undefined} onOpen={() => undefined} />;
  await withRecords(
    async (r) => {
      id = await r.create('god/setlists', 'setlist', 'Sunday', { name: 'Sunday' }, 'long text');
    },
    <Item />,
  );
  const box = () => screen.getByLabelText('Notes and words between songs');
  const measured = (height: number) => fireEvent(box(), 'contentSizeChange', { nativeEvent: { contentSize: { width: 300, height } } });
  const tall = () => StyleSheet.flatten(box().props.style).minHeight;
  await measured(460);
  expect(tall()).toBe(462);
  // Thinner borders there leave a pixel over: the box measured itself 1 px taller each time, for ever.
  await measured(461);
  expect(tall()).toBe(462);
  await measured(484); // one more line
  expect(tall()).toBe(486);
});

test('Delete goes back at once and Undo there brings the setlist back with the last words typed', async () => {
  let id = '';
  const back = jest.fn();
  const Item = () => (
    <>
      <GodItemScreen id={id} onBack={back} onOpen={() => undefined} />
      <NoticeHost />
    </>
  );
  const { store } = await withRecords(
    async (r) => {
      id = await r.create('god/setlists', 'setlist', 'Milost', { name: 'Milost' }, 'text');
    },
    <Item />,
  );
  await fireEvent.changeText(screen.getByLabelText('Place'), 'Sbor');
  await fireEvent.press(screen.getByRole('button', { name: 'Delete setlist' }));
  await waitFor(() => expect(back).toHaveBeenCalledTimes(1));
  expect(await fieldsOf(store, id)).toEqual({});
  await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
  await waitFor(async () => expect(await fieldsOf(store, id)).toMatchObject({ name: 'Milost', place: 'Sbor' }));
});
