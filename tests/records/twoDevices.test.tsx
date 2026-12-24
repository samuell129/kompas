// A text box that is open while the other device's text arrives: neither text may be lost.
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { ItemScreen } from '../../src/collections/ItemScreen';
import { createDayService } from '../../src/days/days';
import { useDayFields, useDayWriter } from '../../src/days/useDay';
import { GodItemScreen } from '../../src/god/GodItemScreen';
import { createFakeGraph } from '../../src/graph/fakeGraph';
import { parseNote } from '../../src/model/note';
import { createRecordService, type RecordFields } from '../../src/records/records';
import { createMemoryStore } from '../../src/store';
import type { Store } from '../../src/store/types';
import { runSync } from '../../src/sync/syncEngine';
import { TaskScreen } from '../../src/tasks/TaskScreen';
import { JournalCard } from '../../src/today/cards';
import { dismissFailed } from '../../src/ui/notice';
import { withRecords } from '../tasks/fixtures';

jest.setTimeout(20_000);
beforeEach(() => jest.spyOn(console, 'warn').mockImplementation(() => undefined));
afterEach(async () => {
  await act(async () => dismissFailed());
  jest.restoreAllMocks();
});

const nav = { onBack: jest.fn(), onOpenTask: jest.fn(), onOpenRecord: jest.fn(), onOpen: jest.fn() };
const wait = (ms: number) => act(async () => void (await new Promise((r) => setTimeout(r, ms))));
const live = async (s: Store) => (await s.getAll()).filter((r) => !r.deleted).map((r) => parseNote(r.content));

/** One record open on the PC and also on the phone, both synced. */
async function twoDevices(folder: string, fields: RecordFields, body: string, screenOf: (id: string) => ReactNode) {
  const graph = createFakeGraph();
  let id = '';
  const Screen = () => screenOf(id);
  const { store } = await withRecords(
    async (r) => {
      id = await r.create(folder as never, 'x', 'Thing', fields, body);
    },
    <Screen />,
  );
  const phone = createMemoryStore();
  const syncPc = () => act(async () => void (await runSync({ store, graph, deviceTag: 'pc' })));
  const syncPhone = () => runSync({ store: phone, graph, deviceTag: 'iphone' });
  await syncPc();
  await syncPhone();
  return { id, store, syncPc, syncPhone, phone: createRecordService(phone) };
}

const task = (id: string) => <TaskScreen id={id} {...nav} />;
const song = (id: string) => <GodItemScreen id={id} {...nav} />;
const item = (id: string) => <ItemScreen id={id} {...nav} />;

describe('the box shows the other device’s text while nothing unsaved is typed in it', () => {
  test.each([
    ['task', 'tasks', 'Description', task, true],
    ['task, not focused', 'tasks', 'Description', task, false],
    ['song', 'god/songs', 'Lyrics and chords', song, true],
    ['tool', 'tools', 'How I use it', item, true],
  ] as const)('%s', async (_n, folder, label, ui, focused) => {
    const d = await twoDevices(folder, { title: 'Thing', name: 'Thing' }, 'first', ui);
    if (_n === 'song') await fireEvent.press(await screen.findByRole('button', { name: 'Edit' }));
    await waitFor(() => expect(screen.getByLabelText(label)).toBeTruthy());
    if (focused) await fireEvent(screen.getByLabelText(label), 'focus');
    await d.phone.setBody(d.id, 'first\nPHONE');
    await d.syncPhone();
    await d.syncPc();
    await wait(50);
    expect(screen.getByLabelText(label).props.value).toBe('first\nPHONE');
    await fireEvent.changeText(screen.getByLabelText(label), 'first\nPHONE\nPC');
    await wait(600);
    expect((await live(d.store)).map((p) => p.body)).toEqual(['first\nPHONE\nPC']);
  });
});

test('text typed over a change that arrives keeps both: theirs in the task, mine in one conflict copy', async () => {
  const d = await twoDevices('tasks', { title: 'Thing' }, 'first', task);
  const box = () => screen.getByLabelText('Description');
  await waitFor(() => expect(box()).toBeTruthy());
  await fireEvent(box(), 'focus');
  await fireEvent.changeText(box(), 'first PC');
  await d.phone.setBody(d.id, 'first PHONE');
  await d.syncPhone();
  await d.syncPc();
  expect(box().props.value).toBe('first PC'); // typing is not interrupted
  await wait(600);
  await fireEvent.changeText(box(), 'first PC and more');
  await wait(600);
  await d.syncPc();
  const notes = await live(d.store);
  expect(notes.map((p) => p.body).sort()).toEqual(['first PC and more', 'first PHONE']);
  const copy = notes.find((p) => p.extra.conflictOf)!;
  expect(copy.body).toBe('first PC and more');
  expect(copy.extra.conflictOf).toBe(d.id);
  // Leaving the box shows what the task holds now.
  await fireEvent(box(), 'blur');
  await wait(20);
  expect(box().props.value).toBe('first PHONE');
});

test('a typed field (a song’s author) follows the other device too', async () => {
  const d = await twoDevices('god/songs', { name: 'Thing', author: 'A' }, '', song);
  await fireEvent.press(await screen.findByRole('button', { name: 'Author: A' }));
  await d.phone.update(d.id, (f) => ({ ...f, author: 'Phone author' }));
  await d.syncPhone();
  await d.syncPc();
  await wait(50);
  expect(screen.getByLabelText('Author').props.value).toBe('Phone author');
});

test('chapters: another device’s chapter shows, and editing one here keeps it', async () => {
  const d = await twoDevices('books', { name: 'Thing', status: 'reading', chapters: [{ name: 'One' }] }, '', item);
  await waitFor(() => expect(screen.getByLabelText('Chapter 1 name')).toBeTruthy());
  await d.phone.update(d.id, (f) => ({ ...f, chapters: [{ name: 'One' }, { name: 'Two from phone' }] }));
  await d.syncPhone();
  await d.syncPc();
  await waitFor(() => expect(screen.getByLabelText('Chapter 2 name').props.value).toBe('Two from phone'));
  await fireEvent.changeText(screen.getByLabelText('Chapter 1 name'), 'One, PC');
  await wait(600);
  expect((await live(d.store))[0].extra.chapters).toEqual([{ name: 'One, PC' }, { name: 'Two from phone' }]);
});

function Journal() {
  const fields = useDayFields('2026-12-22');
  const writer = useDayWriter('2026-12-22');
  return <JournalCard dateKey="2026-12-22" fields={fields} writer={writer} questions={[{ id: 'happened', text: 'Q' }]} />;
}

test('the journal: text typed over a longer answer from the phone keeps both', async () => {
  const graph = createFakeGraph();
  const { store } = await withRecords(
    async (_r, s) => {
      await createDayService(s).update('2026-12-22', (f) => ({ ...f, 'journal-happened': 'Morning.' }));
    },
    <Journal />,
  );
  const phone = createMemoryStore();
  const syncPc = () => act(async () => void (await runSync({ store, graph, deviceTag: 'pc' })));
  const syncPhone = () => runSync({ store: phone, graph, deviceTag: 'iphone' });
  await fireEvent.press(screen.getByRole('button', { name: 'Q' }));
  await syncPc();
  await syncPhone();
  await waitFor(() => expect(screen.getByLabelText('Answer: Q').props.value).toBe('Morning.'));
  await fireEvent(screen.getByLabelText('Answer: Q'), 'focus');
  await fireEvent.changeText(screen.getByLabelText('Answer: Q'), 'Morning. PC');
  await createDayService(phone).update('2026-12-22', (f) => ({ ...f, 'journal-happened': 'Morning. PHONE' }));
  await syncPhone();
  await syncPc();
  await wait(600);
  expect((await live(store)).map((p) => p.extra['journal-happened']).sort()).toEqual(['Morning. PC', 'Morning. PHONE']);
});
