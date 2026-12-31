import { screen, waitFor } from '@testing-library/react-native';
import { Text } from 'react-native';
import { EventsProvider } from '../../src/calendar/EventsProvider';
import { HelperError, type HelperClient } from '../../src/calendar/helperClient';
import { useVerseOfTheDay } from '../../src/calendar/useVerse';
import { createDayService } from '../../src/days/days';
import { dayStarted } from '../../src/days/dayFields';
import { createSettingsService } from '../../src/settings/sharedSettings';
import { withRecords, type MemoryStore } from '../tasks/fixtures';

const VERSE = 'The Lord is my shepherd; I shall not want. (Psalm 23:1)';

function fakeClient(verse: HelperClient['verse'] = jest.fn(async () => VERSE)): HelperClient {
  return {
    calendars: jest.fn(async () => []),
    events: jest.fn(async () => []),
    create: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
    series: jest.fn(),
    verse,
    whoami: jest.fn(),
    connectGoogle: jest.fn(),
    disconnectGoogle: jest.fn(),
    members: jest.fn(),
    addMember: jest.fn(),
    removeMember: jest.fn(),
    ical: jest.fn(),
    prices: jest.fn(),
    reminders: jest.fn(),
    testReminder: jest.fn(),
    setReminders: jest.fn(),
  } as HelperClient;
}

function Harness({ dateKey, isToday }: { dateKey: string; isToday: boolean }) {
  useVerseOfTheDay(dateKey, isToday);
  return <Text>ready</Text>;
}

async function open(
  client: HelperClient | null,
  opts: { dateKey?: string; isToday?: boolean; seed?: (s: MemoryStore) => Promise<void> } = {},
) {
  let store!: MemoryStore;
  await withRecords(
    async (_r, s) => {
      store = s;
      await createSettingsService(s).update({ verseTranslation: '111' });
      await opts.seed?.(s);
    },
    <EventsProvider client={client}>
      <Harness dateKey={opts.dateKey ?? '2026-12-08'} isToday={opts.isToday ?? true} />
    </EventsProvider>,
  );
  await screen.findByText('ready');
  return { store, days: createDayService(store) };
}

const flush = () => new Promise((r) => setTimeout(r, 50));

test('today with no verse fetches it once and saves it to the day file', async () => {
  const client = fakeClient();
  const { days } = await open(client);
  await waitFor(async () => expect((await days.get('2026-12-08'))?.fields.verse).toBe(VERSE));
  expect(client.verse).toHaveBeenCalledTimes(1);
  expect(client.verse).toHaveBeenCalledWith('111');
});

test('a verse already there (typed or saved) is never replaced', async () => {
  const client = fakeClient();
  const { days } = await open(client, { seed: (s) => createDayService(s).update('2026-12-08', (f) => ({ ...f, verse: 'My own verse' })) });
  await flush();
  expect(client.verse).not.toHaveBeenCalled();
  expect((await days.get('2026-12-08'))?.fields.verse).toBe('My own verse');
});

test('a verse typed while the request is running is kept', async () => {
  let answer!: (v: string) => void;
  const client = fakeClient(jest.fn(() => new Promise<string>((r) => (answer = r))));
  const { days } = await open(client);
  await waitFor(() => expect(client.verse).toHaveBeenCalled());
  await days.update('2026-12-08', (f) => ({ ...f, verse: 'Typed meanwhile' }));
  answer(VERSE);
  await flush();
  expect((await days.get('2026-12-08'))?.fields.verse).toBe('Typed meanwhile');
});

test('another day does not fetch', async () => {
  const client = fakeClient();
  const { days } = await open(client, { dateKey: '2026-12-01', isToday: false });
  await flush();
  expect(client.verse).not.toHaveBeenCalled();
  expect(await days.get('2026-12-01')).toBeNull();
});

test('not set up: nothing happens', async () => {
  const { days } = await open(null);
  await flush();
  expect(await days.get('2026-12-08')).toBeNull();
});

test('offline: nothing happens, no error shown', async () => {
  const client = fakeClient(jest.fn(async () => Promise.reject(new HelperError('offline'))));
  const { days } = await open(client);
  await waitFor(() => expect(client.verse).toHaveBeenCalled());
  await flush();
  expect(await days.get('2026-12-08')).toBeNull();
  expect(screen.queryByText(/offline|error|failed/i)).toBeNull();
});

test('saving the verse does not start the day', async () => {
  const { days } = await open(fakeClient());
  await waitFor(async () => expect((await days.get('2026-12-08'))?.fields.verse).toBe(VERSE));
  expect(dayStarted((await days.get('2026-12-08'))!.fields)).toBe(false);
});
