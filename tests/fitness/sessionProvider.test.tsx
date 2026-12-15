// The running workout kept on the device and saved once (spec 8.12; plan Review Focus 1–3).
import { act, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { createDayService } from '../../src/days/days';
import type { Routine } from '../../src/fitness/routine';
import { doneSet, restLeft, startSession, startSet, type Session } from '../../src/fitness/session';
import { SESSION_KEY, SessionProvider, useSession, type SessionApi } from '../../src/fitness/SessionProvider';
import { splitFrontmatter } from '../../src/model/note';
import { deviceStorage } from '../../src/ui/deviceStorage';
import { addTask, withRecords, type MemoryStore } from '../tasks/fixtures';
import { unlockAudio } from '../../src/fitness/cues';

jest.mock('../../src/fitness/cues', () => ({ beep: jest.fn(), buzz: jest.fn(), keepAwake: jest.fn(), unlockAudio: jest.fn() }));

const T0 = new Date(2026, 11, 14, 17, 0).getTime();
const S = 1000;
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
function Probe() {
  api = useSession();
  const s = api?.session;
  return <Text testID="probe">{s ? `${s.phase} ${restLeft(s, api!.now)} ${s.mode === 'sets' ? s.log[0].length : ''}` : 'none'}</Text>;
}

let clock = T0;
async function mount(seed?: (r: Parameters<Parameters<typeof withRecords>[0]>[0], store: MemoryStore) => Promise<void>) {
  return withRecords(
    async (r, store) => seed?.(r, store),
    <SessionProvider now={() => clock}>
      <Probe />
    </SessionProvider>,
  );
}

const tasksIn = async (store: MemoryStore) =>
  (await store.getAll()).filter((r) => !r.deleted && r.path.startsWith('tasks/')).map((r) => splitFrontmatter(r.content)!.fields);

beforeEach(() => {
  jest.useFakeTimers({ advanceTimers: true, now: T0 });
  clock = T0;
  api = null;
  deviceStorage.set(SESSION_KEY, null);
});
afterEach(() => jest.useRealTimers());

test('a reload in the middle of a rest continues the countdown and keeps the sets (Review Focus 1)', async () => {
  const s: Session = doneSet(startSet(startSession(routine, '2026-12-14', T0), T0), T0);
  deviceStorage.set(SESSION_KEY, JSON.stringify(s));
  clock = T0 + 20 * S;
  await mount();
  expect(screen.getByTestId('probe').props.children).toBe('rest 40 1');
});

test('Finish twice saves once: one task, done, with the minutes and sets (Review Focus 2)', async () => {
  const { store } = await mount();
  await act(async () => api!.start(routine, '2026-12-14'));
  await act(async () => api!.act((s, now) => doneSet(startSet(s, now), now)));
  clock = T0 + 5 * 60 * S;
  await act(async () => {
    await Promise.all([api!.finish(), api!.finish()]);
  });
  const tasks = await tasksIn(store);
  expect(tasks).toHaveLength(1);
  expect(tasks[0]).toMatchObject({
    title: 'Legs',
    routine: 'R',
    status: 'done',
    completed: '2026-12-14',
    minutes: 5,
    setsLog: ['Squat: 0:00'], // each set logs its time (obsidian_glass timer)
  });
  expect(deviceStorage.get(SESSION_KEY)).toBeNull();
  expect(screen.getByTestId('probe').props.children).toBe('none');
});

test("Finish fills the day's planned workout task for this routine instead of making another (Review Focus 3)", async () => {
  const { store } = await mount(async (r) => {
    await addTask(r, 'Legs', { routine: 'R', planned: '2026-12-14 18:00', area: 'personal' });
  });
  await act(async () => api!.start(routine, '2026-12-14'));
  clock = T0 + 2 * 60 * S;
  await act(async () => api!.finish());
  const tasks = await tasksIn(store);
  expect(tasks).toHaveLength(1);
  expect(tasks[0]).toMatchObject({ routine: 'R', status: 'done', minutes: 2, planned: '2026-12-14 18:00' });
});

test('the Work out habit is ticked on the session day, also when it finishes after midnight', async () => {
  const { store } = await mount();
  await act(async () => api!.start(routine, '2026-12-14'));
  clock = new Date(2026, 11, 15, 0, 20).getTime();
  await act(async () => api!.finish());
  expect((await createDayService(store).get('2026-12-14'))!.fields['habit-workout']).toBe(true);
  expect(await createDayService(store).get('2026-12-15')).toBeNull();
});

test('Stop forgets the session without saving anything', async () => {
  const { store } = await mount();
  await act(async () => api!.start(routine, '2026-12-14'));
  await act(async () => api!.stop());
  expect(await tasksIn(store)).toHaveLength(0);
  expect(deviceStorage.get(SESSION_KEY)).toBeNull();
});

test('Start and each tap unlock the sound, so iPhone Safari lets the timer beep later', async () => {
  (unlockAudio as jest.Mock).mockClear();
  await mount();
  await act(async () => api!.start(routine, '2026-12-14'));
  expect(unlockAudio).toHaveBeenCalledTimes(1);
  await act(async () => api!.act((s, now) => startSet(s, now)));
  expect(unlockAudio).toHaveBeenCalledTimes(2);
});
