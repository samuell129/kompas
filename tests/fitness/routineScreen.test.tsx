// The routines list and one routine's screen (spec 8.12; plan Task 7).
import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { estimateMinutes, exercisesOf, withExercise } from '../../src/fitness/routine';
import { RoutineScreen } from '../../src/fitness/RoutineScreen';
import { RoutinesScreen } from '../../src/fitness/RoutinesScreen';
import { SessionProvider } from '../../src/fitness/SessionProvider';
import { addTask, fieldsOf, withRecords, type Records } from '../tasks/fixtures';

jest.mock('../../src/fitness/cues', () => ({ beep: jest.fn(), buzz: jest.fn(), keepAwake: jest.fn(), unlockAudio: jest.fn() }));

const holder = { id: '' };
function Screen() {
  return (
    <SessionProvider>
      <RoutineScreen id={holder.id} onBack={() => undefined} onStarted={() => undefined} />
    </SessionProvider>
  );
}

const squat = { name: 'Squat', sets: 3, reps: '12', rest: 60, note: '', media: '', pos: 0 };
const plank = { name: 'Plank', sets: 2, reps: '45 s', rest: 30, note: '', media: '', pos: 1 };

async function seedLegs(r: Records) {
  holder.id = await r.create('routines', 'routine', 'Legs', withExercise(withExercise({ name: 'Legs' }, squat, 'a'), plank, 'b'));
}

beforeEach(() => jest.useFakeTimers({ advanceTimers: true, now: new Date(2026, 11, 14, 9, 0) }));
afterEach(() => jest.useRealTimers());

test('the stats of a known routine: exercises, sets, minutes, times done, best rounds', async () => {
  await withRecords(
    async (r) => {
      await seedLegs(r);
      await addTask(r, 'Legs', { routine: holder.id, status: 'done', completed: '2026-12-10', minutes: 30, rounds: 7 });
      await addTask(r, 'Legs', { routine: holder.id, status: 'done', completed: '2026-12-12', minutes: 32, rounds: 9 });
    },
    <Screen />,
  );
  const stats = screen.getByTestId('routine-stats');
  const est = estimateMinutes(exercisesOf(withExercise(withExercise({}, squat, 'a'), plank, 'b')));
  expect(within(stats).getByText('2')).toBeTruthy(); // exercises
  expect(within(stats).getByText('5')).toBeTruthy(); // sets
  expect(within(stats).getByText(String(est))).toBeTruthy();
  expect(within(stats).getByText('2×')).toBeTruthy();
  expect(within(stats).getByText('9')).toBeTruthy(); // best rounds
});

test('adding an exercise puts it last; moving it up changes the order', async () => {
  const { store } = await withRecords(seedLegs, <Screen />);
  await fireEvent.press(screen.getByRole('button', { name: 'Add exercise' }));
  await act(async () => jest.advanceTimersByTimeAsync(800));
  let order = exercisesOf(await fieldsOf(store, holder.id)).map((x) => x.name);
  expect(order).toEqual(['Squat', 'Plank', 'New exercise']);
  await fireEvent.press(screen.getByRole('button', { name: 'Move New exercise up' }));
  await act(async () => jest.advanceTimersByTimeAsync(800));
  order = exercisesOf(await fieldsOf(store, holder.id)).map((x) => x.name);
  expect(order).toEqual(['Squat', 'New exercise', 'Plank']);
});

test('the Sets / AMRAP switch writes the format', async () => {
  const { store } = await withRecords(seedLegs, <Screen />);
  await fireEvent.press(screen.getByRole('radio', { name: 'AMRAP' }));
  await act(async () => jest.advanceTimersByTimeAsync(800));
  expect((await fieldsOf(store, holder.id)).format).toBe('amrap');
  expect(screen.getByLabelText('Time cap in minutes')).toBeTruthy();
});

test('past sessions list only the finished workouts of this routine', async () => {
  await withRecords(
    async (r) => {
      await seedLegs(r);
      await addTask(r, 'Legs', { routine: holder.id, status: 'done', completed: '2026-12-10', minutes: 30 });
      await addTask(r, 'Legs', { routine: holder.id, planned: '2026-12-15' });
      await addTask(r, 'Run', { routine: 'OTHER', status: 'done', completed: '2026-12-11', minutes: 20 });
    },
    <Screen />,
  );
  const past = screen.getByTestId('routine-past');
  expect(within(past).getAllByTestId('past-session')).toHaveLength(1);
  expect(within(past).getByText(/30 min/)).toBeTruthy();
});

test('the routines list shows each routine with its details and how often it was done', async () => {
  await withRecords(
    async (r) => {
      await seedLegs(r);
      await r.update(holder.id, (f) => ({ ...f, routineType: 'Strength', length: '40 min', difficulty: 'Medium' }));
      await addTask(r, 'Legs', { routine: holder.id, status: 'done', completed: '2026-12-10' });
    },
    <RoutinesScreen onOpen={() => undefined} />,
  );
  expect(screen.getByText('Legs')).toBeTruthy();
  expect(screen.getByText('Strength, 40 min, Medium')).toBeTruthy();
  expect(screen.getByText('1× done')).toBeTruthy();
});

test('deleting an exercise leaves "removed, Undo" for a while, with no question first', async () => {
  const { store } = await withRecords(seedLegs, <Screen />);
  await fireEvent.press(await screen.findByLabelText('Delete Squat'));
  expect(screen.getByText('Squat removed')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Undo removing Squat' }));
  expect(screen.getByLabelText('Delete Squat')).toBeTruthy();
  expect(JSON.stringify(await fieldsOf(store, holder.id))).toContain('Squat');
});
