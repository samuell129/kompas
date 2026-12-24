// Findings of the whole-branch review of stage 5, each pinned by a test.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { Text } from 'react-native';
import { createDayService } from '../../src/days/days';
import type { Routine } from '../../src/fitness/routine';
import { exercisesOf, moveExercise, removeExercise, withExercise } from '../../src/fitness/routine';
import { RoutineScreen } from '../../src/fitness/RoutineScreen';
import { startSession } from '../../src/fitness/session';
import { SAVING_KEY, SESSION_KEY, SessionProvider, useSession, type SessionApi } from '../../src/fitness/SessionProvider';
import { SessionScreen } from '../../src/fitness/SessionScreen';
import { HealthScreen } from '../../src/fitness/HealthScreen';
import { splitFrontmatter } from '../../src/model/note';
import { NotesProvider } from '../../src/notes/NotesContext';
import { createNotesService } from '../../src/notes/notesService';
import { createRecordService } from '../../src/records/records';
import { createMemoryStore } from '../../src/store';
import { NewTaskProvider } from '../../src/tasks/NewTask';
import { TodayScreen } from '../../src/today/TodayScreen';
import { deviceStorage } from '../../src/ui/deviceStorage';
import { addTask, fieldsOf, withRecords } from '../tasks/fixtures';

jest.mock('../../src/fitness/cues', () => ({ beep: jest.fn(), buzz: jest.fn(), keepAwake: jest.fn(), unlockAudio: jest.fn() }));
jest.mock('../../src/ui/confirm', () => ({ confirmAction: jest.fn(), confirmDelete: jest.fn() }));

const T0 = new Date(2026, 11, 14, 17, 0).getTime();
const routine = (exercises: Routine['exercises']): Routine => ({
  id: 'R',
  name: 'Legs',
  type: '',
  length: '',
  difficulty: '',
  equipment: '',
  format: 'sets',
  timeCap: 20,
  exercises,
});
const squat = { key: 'a', name: 'Squat', sets: 1, reps: '12', rest: 0, note: '', media: '', pos: 0 };

let api: SessionApi | null = null;
function Grab() {
  api = useSession();
  return <Text testID="has">{api?.session ? 'yes' : 'no'}</Text>;
}

beforeEach(() => {
  jest.useFakeTimers({ advanceTimers: true, now: T0 });
  deviceStorage.set(SESSION_KEY, null);
  deviceStorage.set(SAVING_KEY, null);
  api = null;
});
afterEach(() => jest.useRealTimers());

const tasksIn = async (store: ReturnType<typeof createMemoryStore>) =>
  (await store.getAll()).filter((r) => !r.deleted && r.path.startsWith('tasks/')).map((r) => splitFrontmatter(r.content)!.fields);

// Finding 1 (Critical): tapping in and out of Steps must not turn 12345 into 12.345.
test('Steps: blur without typing keeps 12345, and "10,000" saves 10000', async () => {
  const { store } = await withRecords(
    async (_r, s) => {
      await createDayService(s).update('2026-12-14', () => ({ steps: 12345 }));
    },
    <HealthScreen onOpen={() => undefined} />,
  );
  const input = screen.getByLabelText('Steps today');
  await fireEvent(input, 'focus');
  await fireEvent(input, 'blur');
  await act(async () => jest.advanceTimersByTimeAsync(300));
  expect((await createDayService(store).get('2026-12-14'))!.fields.steps).toBe(12345);
  await fireEvent.changeText(input, '10,000');
  await fireEvent(input, 'blur');
  await act(async () => jest.advanceTimersByTimeAsync(300));
  expect((await createDayService(store).get('2026-12-14'))!.fields.steps).toBe(10000);
});

// Finding 2: a routine with no exercises cannot start, and a stored empty session can still be stopped.
test('an empty routine does not start; a stored empty session shows a message and Stop', async () => {
  await withRecords(
    async () => undefined,
    <SessionProvider now={() => Date.now()}>
      <Grab />
      <SessionScreen onClose={() => undefined} />
    </SessionProvider>,
  );
  await act(async () => api!.start(routine([]), '2026-12-14'));
  expect(api!.session).toBeNull();
  await act(async () => api!.start(routine([{ ...squat, name: '' }]), '2026-12-14'));
  expect(api!.session).toBeNull();
});

test('a broken stored session (no exercises) shows a message and can be stopped', async () => {
  deviceStorage.set(SESSION_KEY, JSON.stringify({ ...startSession(routine([squat]), '2026-12-14', T0), plan: [], log: [] }));
  const { confirmAction } = jest.requireMock('../../src/ui/confirm');
  await withRecords(
    async () => undefined,
    <SessionProvider now={() => Date.now()}>
      <Grab />
      <SessionScreen onClose={() => undefined} />
    </SessionProvider>,
  );
  expect(screen.getByText('This routine has no exercises.')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Stop workout' }));
  await act(async () => (confirmAction as jest.Mock).mock.calls.at(-1)[3]());
  expect(api!.session).toBeNull();
});

test('the Work out card offers no Start now for a routine without exercises', async () => {
  function Harness() {
    const [key, setKey] = useState('2026-12-14');
    return <TodayScreen dateKey={key} onGo={setKey} />;
  }
  await withRecords(
    async (r) => {
      const id = await r.create('routines', 'routine', 'Empty', { name: 'Empty' });
      await addTask(r, 'Empty', { routine: id, planned: '2026-12-14' });
    },
    <SessionProvider>
      <Harness />
    </SessionProvider>,
  );
  await fireEvent.press(await screen.findByRole('button', { name: 'Details of Work out' }));
  expect(await screen.findByRole('button', { name: 'Empty ▾' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Start workout now' })).toBeNull();
});

// Finding 3: a failed save is kept and finished the next time the app opens, once.
test('a Finish whose write fails keeps the workout and saves it on the next start, once', async () => {
  const store = createMemoryStore();
  const records = createRecordService(store, () => new Date(T0));
  const service = createNotesService(store, 'pc');
  const tree = (
    <NotesProvider value={{ store, service, records }}>
      <NewTaskProvider>
        <SessionProvider now={() => Date.now()}>
          <Grab />
        </SessionProvider>
      </NewTaskProvider>
    </NotesProvider>
  );
  await render(tree);
  await act(async () => api!.start(routine([squat]), '2026-12-14'));
  const put = jest.spyOn(store, 'put').mockRejectedValueOnce(new Error('disk full'));
  let ok: boolean | undefined;
  await act(async () => {
    ok = await api!.finish();
  });
  put.mockRestore();
  expect(ok).toBe(false);
  expect(api!.saveError).toMatch(/disk full/);
  expect(deviceStorage.get(SAVING_KEY)).not.toBeNull();
  expect(await tasksIn(store)).toHaveLength(0);

  await render(tree); // the app opened again (a second copy: the first one's save already ran)
  await act(async () => jest.advanceTimersByTimeAsync(500));
  const tasks = await tasksIn(store);
  expect(tasks).toHaveLength(1);
  expect(tasks[0]).toMatchObject({ routine: 'R', status: 'done' });
  expect(deviceStorage.get(SAVING_KEY)).toBeNull();
  expect((await createDayService(store).get('2026-12-14'))!.fields['habit-workout']).toBe(true);
});

// Finding 4: leaving a field of an exercise does not write back the other fields from an old copy.
test("blurring an exercise's name does not undo a rest changed on the other device", async () => {
  const holder = { id: '' };
  function Screen() {
    return (
      <SessionProvider>
        <RoutineScreen id={holder.id} onBack={() => undefined} onStarted={() => undefined} />
      </SessionProvider>
    );
  }
  const { store, records } = await withRecords(
    async (r) => {
      holder.id = await r.create('routines', 'routine', 'Legs', withExercise({ name: 'Legs' }, { ...squat, rest: 60 }, 'a'));
    },
    <Screen />,
  );
  await act(async () => {
    await records.update(holder.id, (f) => ({ ...f, 'exercise-a': { ...(f['exercise-a'] as object), rest: 90 } }));
  });
  const name = await screen.findByLabelText('Name of Squat');
  await fireEvent(name, 'focus');
  await fireEvent(name, 'blur');
  await act(async () => jest.advanceTimersByTimeAsync(800));
  expect(exercisesOf(await fieldsOf(store, holder.id))[0].rest).toBe(90);
  expect(screen.getByLabelText('Rest, s of Squat').props.value).toBe('90');
});

// Finding 5: a move after a delete rewrites only the two exercises that swap.
test('moveExercise swaps two positions and leaves every other exercise field as it was', () => {
  let f = withExercise({}, { ...squat, name: 'A' }, 'a');
  f = withExercise(f, { ...squat, name: 'B' }, 'b');
  f = withExercise(f, { ...squat, name: 'C' }, 'c');
  f = withExercise(f, { ...squat, name: 'D' }, 'd');
  f = removeExercise(f, 'b'); // pos 0, 2, 3 left
  f = { ...f, 'exercise-d': { ...(f['exercise-d'] as object), extra: 'kept' } };
  const moved = moveExercise(f, 'a', 1);
  expect(exercisesOf(moved).map((x) => x.name)).toEqual(['C', 'A', 'D']);
  expect(moved['exercise-d']).toBe(f['exercise-d']);
});

// Finding 6: the time field follows the day shown, and leaving it empty-handed changes nothing.
test("the Work out card's time follows the day shown", async () => {
  function Harness() {
    const [key, setKey] = useState('2026-12-14');
    return <TodayScreen dateKey={key} onGo={setKey} />;
  }
  await withRecords(
    async (r) => {
      const id = await r.create('routines', 'routine', 'Legs', withExercise({ name: 'Legs' }, squat, 'a'));
      await addTask(r, 'Legs', { routine: id, planned: '2026-12-14 07:00' });
    },
    <SessionProvider>
      <Harness />
    </SessionProvider>,
  );
  await fireEvent.press(await screen.findByRole('button', { name: 'Details of Work out' }));
  expect((await screen.findByLabelText('Workout time')).props.value).toBe('07:00');
  await fireEvent.press(screen.getByRole('button', { name: 'Next day' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Details of Work out' }));
  expect(screen.queryByLabelText('Workout time')?.props.value ?? '').toBe('');
});
