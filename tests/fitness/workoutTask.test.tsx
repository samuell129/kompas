import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { createMemoryStore } from '../../src/store';
import { createNotesService } from '../../src/notes/notesService';
import { NotesProvider } from '../../src/notes/NotesContext';
import { createDayService } from '../../src/days/days';
import { createRecordService } from '../../src/records/records';
import { NewTaskProvider } from '../../src/tasks/NewTask';
import { TodayScreen } from '../../src/today/TodayScreen';
import { toTask } from '../../src/tasks/task';
import { durationFor, planWorkout, workoutOn } from '../../src/fitness/workoutTask';
import { withExercise, type Routine } from '../../src/fitness/routine';
import type { IndexEntry } from '../../src/data/fileIndex';
import { splitFrontmatter } from '../../src/model/note';
import { router } from 'expo-router';
import { SESSION_KEY, SessionProvider, useSession, type SessionApi } from '../../src/fitness/SessionProvider';
import { deviceStorage } from '../../src/ui/deviceStorage';

jest.mock('expo-router', () => ({ ...jest.requireActual('expo-router'), router: { push: jest.fn() } }));
jest.mock('../../src/fitness/cues', () => ({ beep: jest.fn(), buzz: jest.fn(), keepAwake: jest.fn(), unlockAudio: jest.fn() }));

const DAY = '2026-12-08';
const routine = (id: string, name: string, minutes = 38): Routine => ({
  id,
  name,
  type: '',
  length: '',
  difficulty: '',
  equipment: '',
  format: 'sets',
  timeCap: 20,
  exercises: [{ key: 'a', name: 'x', sets: 1, reps: `${minutes} min`, rest: 0, note: '', media: '', pos: 0 }],
});

async function tasksIn(store: ReturnType<typeof createMemoryStore>) {
  return (await store.getAll())
    .filter((r) => !r.deleted && r.path.startsWith('tasks/'))
    .map((r) => {
      const { fields, body } = splitFrontmatter(r.content)!;
      return toTask({ localId: r.localId, path: r.path, folder: 'tasks', type: 'task', fields, body } as IndexEntry);
    });
}

test('durationFor: the nearest standard length at or above the estimate', () => {
  expect(durationFor(38)).toBe(45);
  expect(durationFor(45)).toBe(45);
  expect(durationFor(0)).toBe(15);
  expect(durationFor(900)).toBe(480);
});

test('planWorkout creates a workout task, then moves that same task to another routine and time', async () => {
  const store = createMemoryStore();
  const records = createRecordService(store, () => new Date(2026, 11, 8, 9, 0));
  const id = await planWorkout(records, [], DAY, routine('R', 'Legs'));
  let all = await tasksIn(store);
  expect(all).toHaveLength(1);
  expect(all[0]).toMatchObject({ id, title: 'Legs', routine: 'R', planned: DAY, duration: 45, area: 'personal', status: 'open' });
  expect(workoutOn(all, DAY)?.id).toBe(id);

  const again = await planWorkout(records, all, DAY, routine('S', 'Run', 20), '18:30');
  all = await tasksIn(store);
  expect(again).toBe(id);
  expect(all).toHaveLength(1);
  expect(all[0]).toMatchObject({ title: 'Run', routine: 'S', planned: `${DAY} 18:30`, duration: 30 });
  expect(workoutOn(all, '2026-12-09')).toBeUndefined();
});

function Harness() {
  const [key, setKey] = useState(DAY);
  return <TodayScreen dateKey={key} onGo={setKey} />;
}

beforeEach(() => jest.useFakeTimers({ advanceTimers: true, now: new Date(2026, 11, 8, 9, 0) }));
afterEach(() => jest.useRealTimers());

test('the Work out card: Choose routine, pick Legs, then it shows Legs and the day remembers it', async () => {
  const store = createMemoryStore();
  const records = createRecordService(store, () => new Date(2026, 11, 8, 9, 0));
  const rid = await records.create(
    'routines',
    'routine',
    'Legs',
    withExercise({ name: 'Legs' }, { name: 'Squat', sets: 3, reps: '12', rest: 60, note: '', media: '', pos: 0 }),
  );
  await render(
    <NotesProvider value={{ store, service: createNotesService(store, 'pc'), records }}>
      <NewTaskProvider>
        <Harness />
      </NewTaskProvider>
    </NotesProvider>,
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Details of Work out' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Choose routine ▾' }));
  await fireEvent.press(screen.getByText('Legs, 5 min'));
  expect(await screen.findByRole('button', { name: 'Legs ▾' })).toBeTruthy();
  const all = await tasksIn(store);
  expect(all.find((t) => t.routine === rid)).toMatchObject({ title: 'Legs', planned: DAY });
  await jest.advanceTimersByTimeAsync(500);
  expect((await createDayService(store).get(DAY))!.fields.routine).toBe(rid);
});

let api: SessionApi | null = null;
function Grab() {
  api = useSession();
  return null;
}

test('Start now on the Work out card starts the chosen routine for that day and opens the timer', async () => {
  deviceStorage.set(SESSION_KEY, null);
  const store = createMemoryStore();
  const records = createRecordService(store, () => new Date(2026, 11, 8, 9, 0));
  const rid = await records.create(
    'routines',
    'routine',
    'Legs',
    withExercise({ name: 'Legs' }, { name: 'Squat', sets: 3, reps: '12', rest: 60, note: '', media: '', pos: 0 }),
  );
  await render(
    <NotesProvider value={{ store, service: createNotesService(store, 'pc'), records }}>
      <SessionProvider>
        <NewTaskProvider>
          <Grab />
          <Harness />
        </NewTaskProvider>
      </SessionProvider>
    </NotesProvider>,
  );
  expect(screen.queryByRole('button', { name: 'Start workout now' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Details of Work out' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Choose routine ▾' }));
  await fireEvent.press(screen.getByText('Legs, 5 min'));
  await fireEvent.press(await screen.findByRole('button', { name: 'Start workout now' }));
  expect(api!.session).toMatchObject({ routineId: rid, day: DAY, name: 'Legs' });
  expect(api!.session!.taskId).toBe((await tasksIn(store)).find((t) => t.routine === rid)!.id);
  expect(router.push).toHaveBeenCalledWith('/workout');
});

test('the routine picker lists every routine inside the card and a search narrows it (owner, 20 Dec)', async () => {
  const store = createMemoryStore();
  const records = createRecordService(store, () => new Date(2026, 11, 8, 9, 0));
  const names = ['Arms', 'Back', 'Core', 'Full body', 'Legs', 'Mobility', 'Morning routine', 'Push', 'Pull', 'Run'];
  for (const n of names) await records.create('routines', 'routine', n, { name: n });
  await render(
    <NotesProvider value={{ store, service: createNotesService(store, 'pc'), records }}>
      <NewTaskProvider>
        <Harness />
      </NewTaskProvider>
    </NotesProvider>,
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Details of Work out' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Choose routine ▾' }));
  for (const n of names) expect(screen.getByText(new RegExp(`^${n}, `))).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Search routines'), 'mo');
  expect(screen.getByText(/^Mobility, /)).toBeTruthy();
  expect(screen.getByText(/^Morning routine, /)).toBeTruthy();
  expect(screen.queryByText(/^Legs, /)).toBeNull();
});

test('the Work out card asks no weight, sleep or steps (owner, 20 Dec)', async () => {
  const store = createMemoryStore();
  await render(
    <NotesProvider value={{ store, service: createNotesService(store, 'pc'), records: createRecordService(store) }}>
      <NewTaskProvider>
        <Harness />
      </NewTaskProvider>
    </NotesProvider>,
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Details of Work out' }));
  expect(screen.queryByLabelText(/^Weight/)).toBeNull();
  expect(screen.queryByLabelText(/^Sleep/)).toBeNull();
  expect(screen.queryByLabelText(/^Steps/)).toBeNull();
});
