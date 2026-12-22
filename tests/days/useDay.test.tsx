import { Text } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';
import { createMemoryStore } from '../../src/store';
import { createNotesService } from '../../src/notes/notesService';
import { NotesProvider } from '../../src/notes/NotesContext';
import { createDayService } from '../../src/days/days';
import { useDayFields, useDayWriter } from '../../src/days/useDay';
import { useNow } from '../../src/ui/useNow';

const KEY = '2026-12-08';
let writer: ReturnType<typeof useDayWriter> | null = null;

function Probe({ dayKey }: { dayKey: string }) {
  const fields = useDayFields(dayKey);
  writer = useDayWriter(dayKey);
  return <Text>{fields === null ? 'no file' : JSON.stringify(fields)}</Text>;
}

async function setup() {
  const store = createMemoryStore();
  const view = await render(
    <NotesProvider value={{ store, service: createNotesService(store, 'pc') }}>
      <Probe dayKey={KEY} />
    </NotesProvider>,
  );
  return { store, view, days: createDayService(store) };
}

beforeEach(() => jest.useFakeTimers({ advanceTimers: true, now: new Date(2026, 11, 8, 8, 0) }));
afterEach(() => jest.useRealTimers());

test('reading a day without a file returns null and creates no file', async () => {
  const { store } = await setup();
  expect(screen.getByText('no file')).toBeTruthy();
  expect(await store.getAll()).toHaveLength(0);
});

test('set() writes at once and the fields show without id/type/created/updated/tags', async () => {
  const { days } = await setup();
  await act(async () => writer!.set('habit-bible', true));
  expect((await days.get(KEY))!.fields).toEqual({ 'habit-bible': true });
  await act(async () => {
    await jest.advanceTimersByTimeAsync(10);
  });
  expect(screen.getByText('{"habit-bible":true}')).toBeTruthy();
});

test('type() saves after 400 ms of quiet with the last value only', async () => {
  const { days, store } = await setup();
  writer!.type('how-bible', 'J', '');
  writer!.type('how-bible', 'J 3', '');
  await act(async () => {
    await jest.advanceTimersByTimeAsync(300);
  });
  expect(await store.getAll()).toHaveLength(0);
  await act(async () => {
    await jest.advanceTimersByTimeAsync(200);
  });
  expect((await days.get(KEY))!.fields).toEqual({ 'how-bible': 'J 3' });
});

test('unmounting before 400 ms still saves the typed text', async () => {
  const { days, view } = await setup();
  writer!.type('journal-joy', 'slunce', '');
  await view.unmount();
  await act(async () => {
    await jest.advanceTimersByTimeAsync(10);
  });
  expect((await days.get(KEY))!.fields).toEqual({ 'journal-joy': 'slunce' });
});

test('clearing a typed field removes it', async () => {
  const { days } = await setup();
  await act(async () => writer!.set('weight', 80));
  writer!.type('weight', '', '80');
  await act(async () => {
    await jest.advanceTimersByTimeAsync(500);
  });
  expect(await days.get(KEY)).toEqual({ fields: {}, body: '' });
});

function Clock() {
  const now = useNow(60_000);
  return <Text>{`${now.getDate()} ${now.getHours()}:${now.getMinutes()}`}</Text>;
}

test('useNow moves on with the clock', async () => {
  jest.setSystemTime(new Date(2026, 11, 8, 23, 59, 30));
  await render(<Clock />);

  expect(screen.getByText('8 23:59')).toBeTruthy();
  await act(async () => {
    await jest.advanceTimersByTimeAsync(60_000);
  });
  expect(screen.getByText('9 0:0')).toBeTruthy();
});

test('useNow ticks on the minute, not a minute after mounting', async () => {
  jest.setSystemTime(new Date(2026, 11, 8, 8, 0, 45));
  await render(<Clock />);
  expect(screen.getByText('8 8:0')).toBeTruthy();
  await act(async () => {
    await jest.advanceTimersByTimeAsync(15_100);
  });
  expect(screen.getByText('8 8:1')).toBeTruthy();
});

test('text typed less than 400 ms before the app is backgrounded or the page hidden is saved', async () => {
  const spy = jest.spyOn(require('react-native').AppState, 'addEventListener');
  const { days } = await setup();
  writer!.type('how-bible', 'J 3', '');
  const handlers = spy.mock.calls.filter(([ev]) => ev === 'change').map(([, h]) => h as (s: string) => void);
  expect(handlers.length).toBeGreaterThan(0);
  await act(async () => handlers.forEach((h) => h('background')));
  expect((await days.get(KEY))?.fields).toEqual({ 'how-bible': 'J 3' });
  spy.mockRestore();
});
