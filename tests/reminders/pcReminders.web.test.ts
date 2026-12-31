import { deviceState, turnOff, turnOn } from '../../src/reminders/device';
import { pcBridge, pcList, pcRemindersOn } from '../../src/reminders/pcReminders';

const bridge = { set: jest.fn(), test: jest.fn(), onOpen: jest.fn() };
const pc = (reminders?: typeof bridge) => Object.assign(window, { kompasDesktop: { auth: {}, reminders } });
beforeEach(() => localStorage.clear());
afterEach(() => void delete (window as { kompasDesktop?: unknown }).kompasDesktop);

test('an older PC app cannot remind; the new one is turned on and off here, with no helper', async () => {
  pc();
  expect(await deviceState()).toBe('pc-app');
  expect(pcBridge()).toBeNull();
  expect(pcRemindersOn()).toBe(false);
  pc(bridge);
  expect(await deviceState()).toBe('off');
  expect(await turnOn(null)).toBe('on');
  expect(pcRemindersOn()).toBe(true);
  expect(await deviceState()).toBe('on');
  expect(await turnOff()).toBe('off');
  expect(pcRemindersOn()).toBe(false);
});

test('the list for the PC app has a page inside Kompas, not a web address', () => {
  expect(pcList([{ at: 5, title: 'A', body: 'b', url: 'https://samuell129.github.io/kompas/task/1?reminder=10:00', tag: '1' }])).toEqual([
    { at: 5, title: 'A', body: 'b', path: '/task/1?reminder=10:00', tag: '1' },
  ]);
});
