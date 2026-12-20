import { useState } from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { createMemoryStore } from '../../src/store';
import { createNotesService } from '../../src/notes/notesService';
import { NotesProvider } from '../../src/notes/NotesContext';
import { createDayService } from '../../src/days/days';
import { TodayScreen } from '../../src/today/TodayScreen';
import { createRecordService } from '../../src/records/records';
import { NewTaskProvider } from '../../src/tasks/NewTask';

const TODAY = '2026-12-08';

function Harness({ start }: { start: string }) {
  const [key, setKey] = useState(start);
  return <TodayScreen dateKey={key} onGo={setKey} />;
}

async function setup(start = TODAY, seed?: (records: ReturnType<typeof createRecordService>) => Promise<void>) {
  const store = createMemoryStore();
  const records = createRecordService(store);
  await seed?.(records);
  const view = await render(
    <NotesProvider value={{ store, service: createNotesService(store, 'pc'), records }}>
      <NewTaskProvider>
        <Harness start={start} />
      </NewTaskProvider>
    </NotesProvider>,
  );
  return { store, view, days: createDayService(store) };
}

beforeEach(() => jest.useFakeTimers({ advanceTimers: true, now: new Date(2026, 11, 8, 9, 0) }));
afterEach(() => jest.useRealTimers());

test('a day without a file says "not started yet" and opening it creates no file', async () => {
  const { store, view } = await setup();
  expect(screen.getByText(/Tuesday 8 December, today, not started yet/)).toBeTruthy();
  await view.unmount();
  await jest.advanceTimersByTimeAsync(500);
  expect(await store.getAll()).toHaveLength(0);
});

test('ticking Bible and typing "J 3" saves habit-bible and how-bible', async () => {
  const { days } = await setup();
  await fireEvent.press(screen.getAllByRole('checkbox', { name: 'Bible' })[0]);
  await fireEvent.changeText(screen.getByLabelText('Text I read'), 'J 3');
  await jest.advanceTimersByTimeAsync(500);
  expect((await days.get(TODAY))!.fields).toEqual({ 'habit-bible': true, 'how-bible': 'J 3' });
});

test('Weight "80,5" or "80.5" saves weight: 80.5; clearing it deletes the field', async () => {
  const { days } = await setup();
  await fireEvent.changeText(screen.getByLabelText('Weight (kg)'), '80,5');
  await jest.advanceTimersByTimeAsync(500);
  expect((await days.get(TODAY))!.fields).toEqual({ weight: 80.5 });

  await fireEvent.changeText(screen.getByLabelText('Weight (kg)'), '80.5');
  await jest.advanceTimersByTimeAsync(500);
  expect((await days.get(TODAY))!.fields).toEqual({ weight: 80.5 });

  await fireEvent.changeText(screen.getByLabelText('Weight (kg)'), '');
  await jest.advanceTimersByTimeAsync(500);
  expect((await days.get(TODAY))!.fields).toEqual({});
});

test('typing in a journal answer and leaving the screen at once still saves it', async () => {
  const { days, view } = await setup();
  await fireEvent.changeText(screen.getByLabelText(/Za co jsem vděčný/), 'rodina');
  await view.unmount();
  await jest.advanceTimersByTimeAsync(10);
  expect((await days.get(TODAY))!.fields).toEqual({ 'journal-grateful': 'rodina' });
});

test('‹ and › move one day; Today returns to today', async () => {
  await setup();
  await fireEvent.press(screen.getByRole('button', { name: 'Previous day' }));
  expect(screen.getByText(/Monday 7 December/)).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Next day' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Next day' }));
  expect(screen.getByText(/Wednesday 9 December/)).toBeTruthy();
  expect(screen.queryByText(/· today/)).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Today' }));
  expect(screen.getByText(/Tuesday 8 December, today/)).toBeTruthy();
});

test('vitamins show "2 of 9" after ticking two', async () => {
  const { days } = await setup();
  expect(screen.getByText('0 of 9')).toBeTruthy();
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Vitamin D' }));
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Železo' }));
  await waitFor(() => expect(screen.getByText('2 of 9')).toBeTruthy());
  expect((await days.get(TODAY))!.fields).toEqual({ 'vitamin-vitamin-d': true, 'vitamin-zelezo': true });
});

test('a habit card shows its "how" label above the text box (owner\'s mockup 2026-12-14)', async () => {
  await setup();
  expect(screen.getByText('Text I read')).toBeTruthy();
  expect(screen.getByLabelText('Text I read')).toBeTruthy();
  expect(screen.getAllByText('How I completed it').length).toBeGreaterThan(0);
});

const seedAgenda = async (r: ReturnType<typeof createRecordService>) => {
  await r.create('tasks', 'task', 'Late report', { title: 'Late report', status: 'open', due: '2026-12-01' });
  await r.create('tasks', 'task', 'Pay rent', { title: 'Pay rent', status: 'open', due: '2026-12-08' });
  await r.create('tasks', 'task', 'Call mum', { title: 'Call mum', status: 'open', planned: '2026-12-08 18:00' });
  await r.create('tasks', 'task', 'Dentist', { title: 'Dentist', status: 'open', planned: '2026-12-10' });
  await r.create('tasks', 'task', 'Old done', { title: 'Old done', status: 'done', due: '2026-12-08' });
};

test("today's agenda lists an overdue task, a task due today and a task planned today in their groups", async () => {
  await setup(TODAY, seedAgenda);
  const overdue = await screen.findByTestId('agenda-overdue');
  expect(within(overdue).getByText('Late report')).toBeTruthy();
  expect(within(screen.getByTestId('agenda-due')).getByText('Pay rent')).toBeTruthy();
  expect(within(screen.getByTestId('agenda-planned')).getByText('Call mum')).toBeTruthy();
  expect(screen.getByText('3 open tasks')).toBeTruthy();
  expect(screen.queryByText('Dentist')).toBeNull();
});

test("another day's agenda has no Overdue group", async () => {
  await setup('2026-12-10', seedAgenda);
  expect(within(await screen.findByTestId('agenda-planned')).getByText('Dentist')).toBeTruthy();
  expect(screen.queryByTestId('agenda-overdue')).toBeNull();
  expect(screen.getByText('1 open task')).toBeTruthy();
});

test('a day with no tasks says "Nothing planned"', async () => {
  await setup('2026-12-20', seedAgenda);
  expect(await screen.findByText('Nothing planned')).toBeTruthy();
});

test('New task on 2026-12-10 prefills planned 2026-12-10', async () => {
  await setup('2026-12-10');
  await fireEvent.press(await screen.findByRole('button', { name: 'New task' }));
  expect(screen.getByLabelText('Planned date').props.value).toBe('2026-12-10');
});

test('a saved verse shows in full as text; a tap opens it for editing (owner, 20 Dec)', async () => {
  const verse =
    '„A anděl jí odpověděl: Duch Svatý přijde na tebe a moc Nejvyššího tě zastíní; proto také to Svaté, co se z tebe narodí, bude nazváno Syn Boží.“ Lukáš 1:35';
  await setup();
  await fireEvent.changeText(screen.getByLabelText('Verse of the day'), verse);
  await fireEvent(screen.getByLabelText('Verse of the day'), 'blur');
  await jest.advanceTimersByTimeAsync(500);
  expect(screen.getByText(verse)).toBeTruthy();
  expect(screen.queryByLabelText('Verse of the day')).toBeNull();
  await fireEvent.press(screen.getByLabelText('Edit the verse'));
  expect(screen.getByLabelText('Verse of the day').props.value).toBe(verse);
});
