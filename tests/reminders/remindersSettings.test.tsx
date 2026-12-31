import { act, fireEvent, screen } from '@testing-library/react-native';
import { HelperError } from '../../src/calendar/helperClient';
import { RemindersSettings } from '../../src/reminders/RemindersSettings';
import { createSettingsService } from '../../src/settings/sharedSettings';
import { withRecords } from '../tasks/fixtures';
import * as pc from '../../src/reminders/pcReminders';
import * as device from '../../src/reminders/device';

jest.mock('../../src/reminders/device');
const mockClient = { reminders: jest.fn(), testReminder: jest.fn() };
jest.mock('../../src/calendar/EventsProvider', () => ({ useEventsActions: () => ({ client: mockClient }) }));
const d = device as jest.Mocked<typeof device>;

async function open(state: device.DeviceState) {
  d.deviceState.mockResolvedValue(state);
  const out = await withRecords(async () => undefined, <RemindersSettings />);
  await act(async () => undefined);
  return createSettingsService(out.store);
}
const press = async (name: string) => {
  await fireEvent.press(screen.getByRole('button', { name }));
  await act(async () => undefined);
};
beforeEach(() => {
  jest.useFakeTimers();
  jest.restoreAllMocks();
  jest.clearAllMocks();
});
afterEach(() => jest.useRealTimers());

test('off: turn on, then a test can be sent', async () => {
  await open('off');
  d.turnOn.mockResolvedValue('on');
  await press('Turn on');
  expect(d.turnOn).toHaveBeenCalledWith(mockClient);
  expect(screen.getByText('On')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Turn on' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Send a test' })).toBeTruthy();
});

test('the test: says when to expect it, then whether it was sent', async () => {
  await open('on');
  d.sendTest.mockResolvedValue(5);
  mockClient.reminders.mockResolvedValue({ key: 'k', last: { at: 9, status: 201 }, waiting: 0 });
  await press('Send a test');
  expect(screen.getByText(/comes in about 10 seconds/)).toBeTruthy();
  await act(async () => void (await jest.advanceTimersByTimeAsync(15_000)));
  expect(screen.getByText(/Sent\./)).toBeTruthy();
});

test('a refused test says so with its number', async () => {
  await open('on');
  d.sendTest.mockResolvedValue(null);
  mockClient.reminders.mockResolvedValue({ key: 'k', last: { at: 9, status: 403 }, waiting: 0 });
  await press('Send a test');
  await act(async () => void (await jest.advanceTimersByTimeAsync(15_000)));
  expect(screen.getByText(/not accepted \(403\)/)).toBeTruthy();
});

test.each([
  ['offline', /online/],
  ['not-set-up', /helper/],
  ['signed-out', /Sign in/],
] as const)('a helper that is %s is explained, and Turn on stays', async (kind, says) => {
  await open('off');
  d.turnOn.mockRejectedValue(new HelperError(kind));
  await press('Turn on');
  expect(screen.getByText(says)).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Turn on' })).toBeTruthy();
});

test('blocked: how to allow it, and check again', async () => {
  await open('blocked');
  expect(screen.getByText('Blocked on this device')).toBeTruthy();
  d.deviceState.mockResolvedValue('off');
  await press('Check again');
  expect(screen.getByRole('button', { name: 'Turn on' })).toBeTruthy();
});

test('Safari on the iPhone, the PC app and an old browser say why not', async () => {
  await open('home-screen');
  expect(screen.getByText(/Add to Home Screen/)).toBeTruthy();
  await screen.unmount();
  await open('pc-app');
  expect(screen.getByText(/PC app/)).toBeTruthy();
  await screen.unmount();
  await open('unsupported');
  expect(screen.getByText(/browser/)).toBeTruthy();
  expect(screen.queryByRole('button')).toBeNull();
});

test('turn off', async () => {
  await open('on');
  d.turnOff.mockResolvedValue('off');
  await press('Turn off');
  expect(screen.getByRole('button', { name: 'Turn on' })).toBeTruthy();
});

test('what reminds is saved for every device', async () => {
  const saved = await open('on');
  await fireEvent(screen.getByLabelText('Today’s tasks'), 'valueChange', false);
  await press('1 hour before');
  expect((await saved.get()).reminders).toMatchObject({ tasks: true, before: '1h', morning: false });
  await fireEvent(screen.getByLabelText('Today’s tasks'), 'valueChange', true);
  await act(async () => undefined);
  const time = () => screen.getByLabelText('Morning message time');
  await fireEvent.changeText(time(), '6:15');
  await fireEvent(time(), 'blur');
  await act(async () => undefined);
  expect((await saved.get()).reminders.at).toBe('06:15');
  await fireEvent.changeText(time(), 'soon');
  await fireEvent(time(), 'blur');
  await act(async () => undefined);
  expect((await saved.get()).reminders.at).toBe('06:15');
  expect(time().props.value).toBe('06:15');
});

test('with no device there is nothing to choose yet', async () => {
  await open('off');
  expect(screen.queryByLabelText('Today’s tasks')).toBeNull();
});

test('the PC app: rings while it runs, and its test needs no helper', async () => {
  const bridge = { set: jest.fn(), test: jest.fn(), onOpen: jest.fn() };
  jest.spyOn(pc, 'pcBridge').mockReturnValue(bridge);
  await open('off');
  expect(screen.getByText(/while Kompas is running/)).toBeTruthy();
  d.turnOn.mockResolvedValue('on');
  await press('Turn on');
  await press('Send a test');
  expect(bridge.test).toHaveBeenCalledWith(expect.objectContaining({ title: 'Kompas can remind you', path: '/settings?pane=reminders' }));
  expect(d.sendTest).not.toHaveBeenCalled();
  expect(screen.getByText(/Windows Settings/)).toBeTruthy();
});
