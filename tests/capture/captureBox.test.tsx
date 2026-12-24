import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { clearEventCache } from '../../src/calendar/eventCache';
import { EventsProvider } from '../../src/calendar/EventsProvider';
import type { HelperClient } from '../../src/calendar/helperClient';
import { splitFrontmatter } from '../../src/model/note';
import { createSettingsService } from '../../src/settings/sharedSettings';
import { createNotesService } from '../../src/notes/notesService';
import InboxScreen from '../../app/(tabs)/inbox';
import { withRecords } from '../tasks/fixtures';

jest.mock('expo-router', () => ({
  useFocusEffect: () => undefined,
  useRouter: () => ({ push: () => undefined, navigate: () => undefined }),
}));

beforeEach(() => {
  // Friday 18 December 2026, 09:00.
  jest.useFakeTimers({ advanceTimers: true, now: new Date(2026, 11, 18, 9, 0) });
  clearEventCache();
});
afterEach(() => jest.useRealTimers());

function fakeClient(): HelperClient {
  return {
    calendars: jest.fn(async () => [
      { id: 'A', name: 'Mine', color: '#111111', primary: true },
      { id: 'F', name: 'Family', color: '#222222', primary: false },
    ]),
    events: jest.fn(async () => []),
    create: jest.fn(async (cal: string) => ({ id: 'new', calendarId: cal, summary: 'x', start: {}, end: {} })),
    update: jest.fn(),
    remove: jest.fn(async () => undefined),
    series: jest.fn(),
    verse: jest.fn(),
    whoami: jest.fn(),
    connectGoogle: jest.fn(),
    disconnectGoogle: jest.fn(),
    members: jest.fn(),
    addMember: jest.fn(),
    removeMember: jest.fn(),
    ical: jest.fn(),
    prices: jest.fn(),
  } as unknown as HelperClient;
}

async function open(client: HelperClient | null) {
  const ui = client ? (
    <EventsProvider client={client}>
      <InboxScreen />
    </EventsProvider>
  ) : (
    <InboxScreen />
  );
  return withRecords(async (_r, store) => {
    await createSettingsService(store).update({ calendars: [{ id: 'F', show: true, area: 'family' }] });
  }, ui);
}

const box = () => screen.getByPlaceholderText('Capture to Inbox…');
const liveTasks = async (store: Awaited<ReturnType<typeof open>>['store']) =>
  (await store.getAll()).filter((r) => !r.deleted && r.path.startsWith('tasks/'));

test('plain text offers nothing to make', async () => {
  await open(fakeClient());
  await fireEvent.changeText(box(), 'call mum');
  expect(screen.queryByRole('button', { name: /^Make / })).toBeNull();
});

test('what was read shows under the box; Enter still puts it in the Inbox', async () => {
  const client = fakeClient();
  const { service } = await open(client);
  await fireEvent.changeText(box(), 'zubař zítra 10:00 #family');
  expect(screen.getByRole('button', { name: 'Make event: Sat 19 Dec, 10:00, Family' })).toBeTruthy();
  expect(screen.getByText('Enter: to Inbox')).toBeTruthy();
  await fireEvent(box(), 'submitEditing');
  await waitFor(async () => expect(await service.list('inbox')).toHaveLength(1));
  expect(client.create).not.toHaveBeenCalled();
});

test('Make event puts it in the area’s calendar at once, clears the box, and Undo deletes it', async () => {
  const client = fakeClient();
  const { service } = await open(client);
  await fireEvent.changeText(box(), 'zubař zítra 10:00 #family');
  await fireEvent.press(screen.getByRole('button', { name: 'Make event: Sat 19 Dec, 10:00, Family' }));
  await waitFor(() => expect(client.create).toHaveBeenCalled());
  const [cal, ev] = (client.create as jest.Mock).mock.calls[0];
  expect(cal).toBe('F');
  expect(ev).toMatchObject({ summary: 'zubař' });
  expect(JSON.stringify(ev.start)).toContain('2026-12-19T10:00');
  expect(JSON.stringify(ev.end)).toContain('2026-12-19T11:00');
  expect(await screen.findByText('Event made: Sat 19 Dec, 10:00, Family')).toBeTruthy();
  expect(box().props.value).toBe('');
  expect(await service.list('inbox')).toHaveLength(0);
  await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
  await waitFor(() => expect(client.remove).toHaveBeenCalledWith('F', 'new', 'this'));
});

test('Ctrl+Enter makes it too', async () => {
  const client = fakeClient();
  await open(client);
  await fireEvent.changeText(box(), 'porada pá 14:00');
  await fireEvent(box(), 'keyPress', { nativeEvent: { key: 'Enter', ctrlKey: true }, preventDefault: () => undefined });
  await waitFor(() => expect(client.create).toHaveBeenCalledWith('A', expect.objectContaining({ summary: 'porada' })));
});

test('a day or priority without a time makes a task; Undo removes it', async () => {
  const { store } = await open(fakeClient());
  await fireEvent.changeText(box(), 'fix printer zítra #work !high');
  await fireEvent.press(screen.getByRole('button', { name: 'Make task: Sat 19 Dec, High priority, Work' }));
  expect(await screen.findByText('Task made: Sat 19 Dec, High priority, Work')).toBeTruthy();
  const tasks = await liveTasks(store);
  expect(tasks).toHaveLength(1);
  expect(splitFrontmatter(tasks[0].content)!.fields).toMatchObject({
    title: 'fix printer',
    priority: 'high',
    area: 'work',
    planned: '2026-12-19',
  });
  await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
  await waitFor(async () => expect(await liveTasks(store)).toHaveLength(0));
});

test('without the calendar helper a time makes a task planned at that time', async () => {
  const { store } = await open(null);
  await fireEvent.changeText(box(), 'zubař zítra 10:00');
  await fireEvent.press(screen.getByRole('button', { name: 'Make task: Sat 19 Dec, 10:00' }));
  await waitFor(async () => expect(await liveTasks(store)).toHaveLength(1));
  expect(splitFrontmatter((await liveTasks(store))[0].content)!.fields).toMatchObject({ title: 'zubař', planned: '2026-12-19 10:00' });
});

test('with nothing left for a title, Make is off', async () => {
  await open(fakeClient());
  await fireEvent.changeText(box(), 'zítra 10:00');
  expect(screen.getByRole('button', { name: 'Make event: Sat 19 Dec, 10:00' }).props.accessibilityState).toMatchObject({ disabled: true });
});

describe('Inbox items', () => {
  async function openWith(ideas: string[], client: HelperClient | null, later?: Date) {
    const ui = client ? (
      <EventsProvider client={client}>
        <InboxScreen />
      </EventsProvider>
    ) : (
      <InboxScreen />
    );
    return withRecords(async (_r, store) => {
      await createSettingsService(store).update({ calendars: [{ id: 'F', show: true, area: 'family' }] });
      const notes = createNotesService(store, 'pc');
      for (const i of ideas) await notes.createIdea(i);
      if (later) jest.setSystemTime(later);
    }, ui);
  }

  test('an item shows what it reads as, from the day it was captured', async () => {
    // Captured Friday, looked at on Sunday: "zítra" is still Saturday.
    await openWith(['zubař zítra 10:00 #family'], fakeClient(), new Date(2026, 11, 20, 9, 0));
    expect(await screen.findByText(/Sat 19 Dec, 10:00, Family$/)).toBeTruthy();
    expect(screen.queryByText('Sun 20 Dec')).toBeNull();
  });

  test('Make event makes it in the area’s calendar and archives the item; Undo deletes it and brings the item back', async () => {
    const client = fakeClient();
    const { service } = await openWith(['zubař zítra 10:00 #family'], client);
    await fireEvent.press(await screen.findByRole('button', { name: 'Make event of zubař zítra 10:00 #family' }));
    await waitFor(() => expect(client.create).toHaveBeenCalledWith('F', expect.objectContaining({ summary: 'zubař' })));
    expect(await screen.findByText('Event made: Sat 19 Dec, 10:00, Family')).toBeTruthy();
    await waitFor(async () => expect(await service.list('inbox')).toHaveLength(0));
    await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(client.remove).toHaveBeenCalledWith('F', 'new', 'this'));
    await waitFor(async () => expect(await service.list('inbox')).toHaveLength(1));
  });

  test('no Make event without the calendar helper; Make task opens filled with the day, time and area', async () => {
    const { store } = await openWith(['zubař zítra 10:00 #work'], null);
    expect(await screen.findByText(/Sat 19 Dec, 10:00, Work$/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Make event of/ })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Make task of zubař zítra 10:00 #work' }));
    expect(screen.getByLabelText('Title').props.value).toBe('zubař');
    await fireEvent.press(screen.getByRole('button', { name: 'Create' }));
    await waitFor(async () => expect(await liveTasks(store)).toHaveLength(1));
    expect(splitFrontmatter((await liveTasks(store))[0].content)!.fields).toMatchObject({ planned: '2026-12-19 10:00', area: 'work' });
  });

  test('a plain item has no pill and no Make event', async () => {
    await openWith(['call mum'], fakeClient());
    expect(await screen.findByText('call mum')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Make event of/ })).toBeNull();
  });
});
