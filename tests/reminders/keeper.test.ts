import { DEFAULT_REMINDERS } from '../../src/reminders/plan';
import { createKeeper } from '../../src/reminders/keeper';
import type { Task } from '../../src/tasks/task';

jest.mock('../../src/reminders/webPush', () => ({ encryptPush: jest.fn(async (m: string, k: { auth: string }) => `${k.auth}|${m}`) }));
const NOW = new Date(2026, 11, 31, 12, 0);
const task = (id: string, planned: string, f: Partial<Task> = {}) =>
  ({ id, title: id, status: 'open', planned, dependsOn: [], checklist: [], setsLog: [], ...f }) as unknown as Task;
const phone = { id: 'a', to: 'https://web.push.apple.com/a', p256dh: 'p', auth: 'A' };
const pc = { id: 'b', to: 'https://fcm.googleapis.com/b', p256dh: 'p', auth: 'B' };
const S = { ...DEFAULT_REMINDERS, morning: false };

test('sends every device its own locked copy, and only what changed since', async () => {
  const send = jest.fn(async (_: unknown[]) => undefined);
  const k = createKeeper();
  const T = [task('x', '2026-12-31 14:00')];
  await k.keep(send, T, S, [phone, pc], NOW);
  expect(send).toHaveBeenCalledTimes(1);
  const items = send.mock.calls[0][0] as { at: number; to: string; body: string }[];
  expect(items.map((i) => i.to)).toEqual([phone.to, pc.to]);
  expect(items[0].at).toBe(new Date(2026, 11, 31, 14).getTime());
  expect(items[0].body).toMatch(/^A\|/);
  expect(JSON.parse(items[0].body.slice(2))).toMatchObject({ web_push: 8030, notification: { title: 'x' } });
  await k.keep(send, T, S, [phone, pc], NOW);
  expect(send).toHaveBeenCalledTimes(1);
  await k.keep(send, [task('x', '2026-12-31 15:00')], S, [phone, pc], NOW);
  expect(send).toHaveBeenCalledTimes(2);
  // Once an hour anyway: another device may have sent an older list.
  await k.keep(send, [task('x', '2026-12-31 15:00')], S, [phone, pc], new Date(2026, 11, 31, 13, 1));
  expect(send).toHaveBeenCalledTimes(3);
});

test('no device: nothing is sent, but the last one turned off clears the list', async () => {
  const send = jest.fn(async (_: unknown[]) => undefined);
  const k = createKeeper();
  await k.keep(send, [task('x', '2026-12-31 14:00')], S, [], NOW);
  expect(send).not.toHaveBeenCalled();
  await k.keep(send, [task('x', '2026-12-31 14:00')], S, [phone], NOW);
  await k.keep(send, [task('x', '2026-12-31 14:00')], S, [], NOW);
  expect(send).toHaveBeenLastCalledWith([]);
});

test('at most 300 in all, the soonest', async () => {
  const send = jest.fn(async (_: unknown[]) => undefined);
  const T = Array.from({ length: 400 }, (_, i) => task(`t${i}`, `2027-0${1 + (i % 9)}-10 10:00`));
  await createKeeper().keep(send, T, S, [phone, pc], NOW);
  const items = send.mock.calls[0][0] as { at: number }[];
  expect(items).toHaveLength(300);
  expect(Math.max(...items.map((i) => i.at))).toBeLessThan(new Date(2027, 4, 1).getTime());
});

test('a list that did not get through: what is late can be told, and it is sent again', async () => {
  const k = createKeeper();
  const ok = jest.fn(async () => undefined);
  const T = [task('x', '2026-12-31 14:00')];
  expect(k.notSet(T, S, NOW)).toBe(0); // nothing known yet
  await k.keep(ok, T, S, [phone], NOW);
  expect(k.notSet(T, S, NOW)).toBe(0);
  const T2 = [...T, task('y', '2026-12-31 16:00')];
  const bad = jest.fn(async () => {
    throw new Error('offline');
  });
  await k.keep(bad, T2, S, [phone], NOW);
  expect(k.notSet(T2, S, NOW)).toBe(1);
  await k.keep(ok, T2, S, [phone], NOW);
  expect(ok).toHaveBeenCalledTimes(2);
  expect(k.notSet(T2, S, NOW)).toBe(0);
});
