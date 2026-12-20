// Stage 6 part 3: Sbor, a Školka lesson's plan and a KD event's teams (spec 8.14).
import type { Href } from 'expo-router';
import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { GodItemScreen } from '../../src/god/GodItemScreen';
import { SborScreen } from '../../src/god/SborScreen';
import { addTask, fieldsOf, withRecords, type Records } from '../tasks/fixtures';

beforeEach(() => jest.useFakeTimers({ advanceTimers: true, now: new Date(2026, 11, 17, 8, 0) }));
afterEach(() => jest.useRealTimers());

let ids: Record<string, string> = {};
async function seed(r: Records) {
  ids = {};
  ids.daniel = await r.create('god/lessons', 'lesson', 'Daniel ve lvích jámě', {
    name: 'Daniel ve lvích jámě',
    date: '2026-12-20',
    goal: 'Bůh chrání ty, kdo mu věří',
    age: '6–10',
    materials: 'papíroví lvi',
    plan: [
      { step: 'Úvod', minutes: '5' },
      { step: 'Hra', minutes: '10-15' },
    ],
  });
  ids.fire = await r.create('god/lessons', 'lesson', 'Tři mládenci v ohni', { name: 'Tři mládenci v ohni', date: '2026-12-13' });
  ids.kd = await r.create('god/kd', 'kdEvent', 'Letní KD 2027', {
    name: 'Letní KD 2027',
    start: '2027-07-05',
    end: '2027-07-09',
    teams: [{ team: 'Lvi', who: 'Petr' }],
  });
  ids.task = await addTask(r, 'Koupit papíry na Školku', { area: 'god' });
  await addTask(r, 'Porada', { area: 'work' });
}

test('Sbor shows the next Školka lesson with its plan, the lessons, KD events and church tasks', async () => {
  await withRecords(seed, <SborScreen onOpen={() => undefined} />);
  expect(screen.getByText('2 lessons, 1 KD event, 1 open task')).toBeTruthy();
  const next = screen.getByTestId('next-lesson');
  expect(within(next).getByText('Daniel ve lvích jámě')).toBeTruthy();
  expect(within(next).getByText('15–20 min')).toBeTruthy();
  expect(within(next).getByLabelText('Plan, 15–20 min: Úvod 5 min, Hra 10-15 min')).toBeTruthy();
  expect(screen.getByText('5 days, 1 team')).toBeTruthy();
  const tasks = screen.getByTestId('church-tasks');
  expect(within(tasks).getByText('Koupit papíry na Školku')).toBeTruthy();
  expect(within(tasks).queryByText('Porada')).toBeNull();
});

test('a church task is ticked done and a new one gets the God area', async () => {
  const { store } = await withRecords(seed, <SborScreen onOpen={() => undefined} />);
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Done: Koupit papíry na Školku' }));
  expect((await fieldsOf(store, ids.task)).status).toBe('done');
  await fireEvent.changeText(screen.getByLabelText('New church task'), 'Vrátit klíče');
  await fireEvent(screen.getByLabelText('New church task'), 'submitEditing');
  const made = (await store.getAll()).find((x) => x.path === 'tasks/vratit-klice.md');
  expect(made?.content).toContain('area: god');
});

test('New lesson asks for a title and date and opens it', async () => {
  const opened: Href[] = [];
  const { store } = await withRecords(seed, <SborScreen onOpen={(h) => opened.push(h)} />);
  await fireEvent.press(screen.getByRole('button', { name: 'New lesson' }));
  await fireEvent.changeText(screen.getByLabelText('Title'), 'Jonáš');
  await fireEvent.changeText(screen.getByLabelText('Date'), '2026-12-27');
  await fireEvent.press(screen.getByRole('button', { name: 'Create' }));
  expect((await store.getAll()).find((x) => x.path === 'god/lessons/jonas.md')?.content).toMatch(/date: '?2026-12-27/);
  expect(String(opened[0])).toMatch(/^\/god-item\//);
});

test("a lesson's plan adds, edits, moves and removes steps", async () => {
  const Item = () => <GodItemScreen id={ids.daniel} onBack={() => undefined} onOpen={() => undefined} />;
  const { store } = await withRecords(seed, <Item />);
  await fireEvent.press(screen.getByRole('button', { name: 'Add a step' }));
  expect(((await fieldsOf(store, ids.daniel)).plan as unknown[]).length).toBe(3);
  await fireEvent.changeText(screen.getByLabelText('Step 3'), 'Modlitba');
  await fireEvent.changeText(screen.getByLabelText('Minutes for step 3'), '5');
  await act(async () => jest.advanceTimersByTimeAsync(600));
  expect((await fieldsOf(store, ids.daniel)).plan).toEqual([
    { step: 'Úvod', minutes: '5' },
    { step: 'Hra', minutes: '10-15' },
    { step: 'Modlitba', minutes: '5' },
  ]);
  await fireEvent.press(screen.getByRole('button', { name: 'Move step 3 up' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Remove step 1' }));
  expect((await fieldsOf(store, ids.daniel)).plan).toEqual([
    { step: 'Modlitba', minutes: '5' },
    { step: 'Hra', minutes: '10-15' },
  ]);
});

test("a KD event's teams add and edit rows", async () => {
  const Item = () => <GodItemScreen id={ids.kd} onBack={() => undefined} onOpen={() => undefined} />;
  const { store } = await withRecords(seed, <Item />);
  await fireEvent.press(screen.getByRole('button', { name: 'Add a team' }));
  await fireEvent.changeText(screen.getByLabelText('Team 2'), 'Orli');
  await fireEvent.changeText(screen.getByLabelText('Who for team 2'), 'Jana, Ondra');
  await act(async () => jest.advanceTimersByTimeAsync(600));
  expect((await fieldsOf(store, ids.kd)).teams).toEqual([
    { team: 'Lvi', who: 'Petr' },
    { team: 'Orli', who: 'Jana, Ondra' },
  ]);
});

test('New lesson and New KD event sit side by side, both blue (owner, 20 Dec)', async () => {
  await withRecords(seed, <SborScreen onOpen={() => undefined} />);
  const row = within(screen.getByTestId('page-actions'));
  expect(row.getByRole('button', { name: 'New lesson' })).toBeTruthy();
  expect(row.getByRole('button', { name: 'New KD event' })).toBeTruthy();
});
