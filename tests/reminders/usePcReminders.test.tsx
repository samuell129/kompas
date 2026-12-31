// The PC app gets the list at once after each change, also offline; nothing when it is off.
import { act } from '@testing-library/react-native';
import * as pc from '../../src/reminders/pcReminders';
import { usePcReminders } from '../../src/reminders/usePcReminders';
import { addTask, withRecords } from '../tasks/fixtures';

const mockGo = jest.fn();
jest.mock('expo-router', () => ({ router: { navigate: (x: unknown) => mockGo(x) } }));

test('sends the list on open and after a change, an empty one when turned off, and opens the page of a click', async () => {
  let open: (path: string) => void = () => undefined;
  const bridge = { set: jest.fn(), test: jest.fn(), onOpen: jest.fn((cb: (p: string) => void) => ((open = cb), () => undefined)) };
  Object.assign(globalThis.window, { kompasDesktop: { auth: {}, reminders: bridge } });
  pc.setPcReminders(true);
  const Keeper = () => {
    usePcReminders();
    return null;
  };
  let id = '';
  const { records } = await withRecords(async (r) => void (id = await addTask(r, 'Call', { planned: '2126-12-09 10:00' })), <Keeper />);
  await act(async () => undefined);
  const titles = () => bridge.set.mock.lastCall![0].map((i: { title: string }) => i.title);
  expect(titles()).toEqual(['Call']);
  const calls = bridge.set.mock.calls.length;
  await act(async () => pc.setPcReminders(false));
  expect(titles()).toEqual([]);
  await act(async () => pc.setPcReminders(true));
  expect(titles()).toEqual(['Call']);
  expect(bridge.set).toHaveBeenCalledTimes(calls + 2);
  await act(async () => void (await records.setTaskStatus(id, 'done', '2026-12-31')));
  expect(titles()).toEqual([]);
  open('/task/1?reminder=10:00');
  open('//evil.example');
  open('https://evil.example');
  expect(mockGo.mock.calls).toEqual([['/task/1?reminder=10:00']]);
});
