// The workout timer screen and the pill on other screens (spec 8.12; plan Task 6).
import { act, fireEvent, screen, within } from '@testing-library/react-native';
import type { Routine } from '../../src/fitness/routine';
import { SESSION_KEY, SessionProvider, useSession, type SessionApi } from '../../src/fitness/SessionProvider';
import { SessionPill } from '../../src/fitness/SessionPill';
import { SessionScreen } from '../../src/fitness/SessionScreen';
import { confirmAction } from '../../src/ui/confirm';
import { deviceStorage } from '../../src/ui/deviceStorage';
import { withRecords } from '../tasks/fixtures';

jest.mock('../../src/fitness/cues', () => ({ beep: jest.fn(), buzz: jest.fn(), keepAwake: jest.fn(), unlockAudio: jest.fn() }));
jest.mock('../../src/ui/confirm', () => ({ confirmAction: jest.fn(), confirmDelete: jest.fn() }));

const T0 = new Date(2026, 11, 14, 17, 0).getTime();
const routine: Routine = {
  id: 'R',
  name: 'Legs',
  type: '',
  length: '',
  difficulty: '',
  equipment: '',
  format: 'sets',
  timeCap: 20,
  exercises: [{ key: 'a', name: 'Squat', sets: 2, reps: '12', rest: 60, note: '', media: '', pos: 0 }],
};

let api: SessionApi | null = null;
function Grab() {
  api = useSession();
  return null;
}
let clock = T0;

async function mount(ui: React.ReactElement) {
  await withRecords(
    async () => undefined,
    <SessionProvider now={() => clock}>
      <Grab />
      {ui}
    </SessionProvider>,
  );
  await act(async () => api!.start(routine, '2026-12-14'));
}

beforeEach(() => {
  jest.useFakeTimers({ advanceTimers: true, now: T0 });
  clock = T0;
  deviceStorage.set(SESSION_KEY, null);
  (confirmAction as jest.Mock).mockReset();
});
afterEach(() => jest.useRealTimers());

test('Start set 1, then Done set 1 shows the rest on the ring; +15 s adds to it (obsidian_glass timer)', async () => {
  await mount(<SessionScreen onClose={() => undefined} />);
  expect(screen.getByRole('header', { name: 'Squat' })).toBeTruthy();
  expect(screen.getByText('Set 1 of 2')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Start set 1' }));
  clock = T0 + 42_000;
  await fireEvent.press(screen.getByRole('button', { name: 'Done set 1' }));
  expect(screen.getByText('Rest')).toBeTruthy();
  expect(screen.getByRole('header', { name: 'Next: Squat' })).toBeTruthy();
  expect(screen.getByTestId('workout-clock').props.children).toBe('1:00');
  expect(screen.getByRole('button', { name: 'Skip rest' })).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Add 15 seconds of rest' }));
  expect(screen.getByTestId('workout-clock').props.children).toBe('1:15');
});

test('the Sets list shows a pill per set with its time, and the current set', async () => {
  await mount(<SessionScreen onClose={() => undefined} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Start set 1' }));
  clock = T0 + 42_000;
  await fireEvent.press(screen.getByRole('button', { name: 'Done set 1' }));
  expect(screen.getByText('1 of 2')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Squat: 1 of 2 sets done, current' })).toBeTruthy();
  expect(within(screen.getByTestId('sets-list')).getByText('0:42')).toBeTruthy();
});

test('tapping an exercise in the Sets list makes it the current one', async () => {
  await mount(<SessionScreen onClose={() => undefined} />);
  const two = {
    ...routine,
    exercises: [...routine.exercises, { key: 'b', name: 'Plank', sets: 1, reps: '45 s', rest: 0, note: '', media: '', pos: 1 }],
  };
  await act(async () => {
    api!.stop();
    await api!.start(two, '2026-12-14');
  });
  await fireEvent.press(screen.getByRole('button', { name: 'Plank: 0 of 1 sets done' }));
  expect(screen.getByRole('header', { name: 'Plank' })).toBeTruthy();
  expect(screen.getByText('0:45 hold')).toBeTruthy();
});

test('Stop before any set asks first and then discards the workout', async () => {
  const onClose = jest.fn();
  await mount(<SessionScreen onClose={onClose} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Stop workout' }));
  expect(confirmAction).toHaveBeenCalledTimes(1);
  expect(api!.session).not.toBeNull();
  await act(async () => (confirmAction as jest.Mock).mock.calls[0][3]());
  expect(api!.session).toBeNull();
  expect(onClose).toHaveBeenCalled();
});

test('Stop after a set ends the workout and shows it, ready to save or discard', async () => {
  await mount(<SessionScreen onClose={() => undefined} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Start set 1' }));
  clock = T0 + 30_000;
  await fireEvent.press(screen.getByRole('button', { name: 'Done set 1' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Stop workout' }));
  expect(confirmAction).not.toHaveBeenCalled();
  expect(screen.getByText('Workout done')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Finish and save the workout' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Discard workout' })).toBeTruthy();
});

test('AMRAP: Round 1 done counts the round with its time', async () => {
  await mount(<SessionScreen onClose={() => undefined} />);
  await act(async () => {
    api!.stop();
    await api!.start({ ...routine, format: 'amrap', timeCap: 10 }, '2026-12-14');
  });
  expect(screen.getByText('As many rounds as possible')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Start 10:00' }));
  clock = T0 + 95_000;
  await fireEvent.press(screen.getByRole('button', { name: 'Round 1 done' }));
  expect(screen.getByText('1 round done')).toBeTruthy();
  expect(within(screen.getByTestId('rounds-list')).getByText('1:35')).toBeTruthy();
});

test('the pill shows the running workout on another screen and opens it', async () => {
  const onOpen = jest.fn();
  await mount(<SessionPill onOpen={onOpen} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Open workout Legs' }));
  expect(onOpen).toHaveBeenCalled();
  expect(screen.getByTestId('session-pill-clock')).toBeTruthy();
});

test('the pill hides on the workout screen itself', async () => {
  await mount(<SessionPill onOpen={() => undefined} hidden />);
  expect(screen.queryByRole('button', { name: 'Open workout Legs' })).toBeNull();
});

test("AMRAP: each exercise shows this round's time, a big finished button, then last and average", async () => {
  await mount(<SessionScreen onClose={() => undefined} />);
  const two = {
    ...routine,
    format: 'amrap' as const,
    timeCap: 10,
    exercises: [...routine.exercises, { key: 'b', name: 'Plank', sets: 1, reps: '45 s', rest: 0, note: '', media: '', pos: 1 }],
  };
  await act(async () => {
    api!.stop();
    await api!.start(two, '2026-12-14');
  });
  await fireEvent.press(screen.getByRole('button', { name: 'Start 10:00' }));
  clock = T0 + 41_000;
  await fireEvent.press(screen.getByRole('button', { name: 'Squat finished' }));
  const rows = () => within(screen.getByTestId('round-list'));
  expect(rows().getByLabelText('Squat this round 0:41')).toBeTruthy();
  clock = T0 + 92_000; // Plank 51 s: 6 s over its 45 s
  await act(async () => undefined);
  await fireEvent.press(screen.getByRole('button', { name: 'Plank finished' }));
  expect(screen.getByText('1 round done')).toBeTruthy();
  expect(rows().getByLabelText('Squat last 0:41, average 0:41')).toBeTruthy();
  expect(rows().getByLabelText('Plank last 0:51, average 0:51')).toBeTruthy();
});
