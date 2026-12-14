// The workout timer screen and the pill on other screens (spec 8.12; plan Task 6).
import { act, fireEvent, screen } from '@testing-library/react-native';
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

test('Start set, then Done set shows the rest countdown; +15 s adds to it', async () => {
  await mount(<SessionScreen onClose={() => undefined} />);
  expect(screen.getByText('Squat')).toBeTruthy();
  expect(screen.getByText(/^Set 1 of 2/)).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Start set' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Done set' }));
  expect(screen.getByTestId('workout-clock').props.children).toBe('1:00');
  expect(screen.getByRole('button', { name: 'Skip rest' })).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Add 15 seconds of rest' }));
  expect(screen.getByTestId('workout-clock').props.children).toBe('1:15');
});

test('Stop asks first and ends the workout only when confirmed', async () => {
  const onClose = jest.fn();
  await mount(<SessionScreen onClose={onClose} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Stop workout' }));
  expect(confirmAction).toHaveBeenCalledTimes(1);
  expect(api!.session).not.toBeNull();
  await act(async () => (confirmAction as jest.Mock).mock.calls[0][3]());
  expect(api!.session).toBeNull();
  expect(onClose).toHaveBeenCalled();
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
