// The sync icon on the phone's Home: nothing while all is well, so what shows means something.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SyncIcon } from '../../src/home/SyncIcon';
import { useSyncStatus, type SyncStatusState } from '../../src/sync/syncStatus';

const set = (s: Partial<SyncStatusState>) => act(async () => useSyncStatus.setState(s));
const icon = () => screen.queryByRole('button')?.props.accessibilityLabel ?? null;

beforeEach(() => {
  jest.useFakeTimers();
  useSyncStatus.setState({ status: 'ok', conflicts: 0, saving: false });
});
afterEach(() => jest.useRealTimers());

test('a regular check shows nothing; saving your change spins, turns into a tick and goes away', async () => {
  await render(<SyncIcon onOpen={() => undefined} />);
  expect(icon()).toBeNull();
  await set({ status: 'syncing' });
  expect(icon()).toBeNull();
  await set({ status: 'ok' });
  expect(icon()).toBeNull();
  await set({ status: 'syncing', saving: true });
  expect(icon()).toBe('Saving');
  await set({ status: 'ok', saving: false });
  expect(icon()).toBe('Synced');
  await act(async () => void jest.advanceTimersByTime(2100));
  expect(icon()).toBeNull();
});

test('offline, signed out, an error or a conflict stays, also while a sync tries again', async () => {
  await render(<SyncIcon onOpen={() => undefined} />);
  await set({ status: 'offline' });
  expect(icon()).toBe('Offline');
  await set({ status: 'syncing', saving: true });
  expect(icon()).toBe('Offline');
  await set({ status: 'error', saving: false });
  expect(icon()).toBe('Sync error');
  await set({ status: 'syncing' });
  expect(icon()).toBe('Sync error');
  await set({ status: 'signed-out' });
  expect(icon()).toBe('Signed out');
  await set({ status: 'ok', conflicts: 2 });
  expect(icon()).toBe('2 conflicts');
  await set({ conflicts: 0 });
  expect(icon()).toBeNull();
});

test('a press opens the sync part of Settings', async () => {
  const open = jest.fn();
  await render(<SyncIcon onOpen={open} />);
  await set({ status: 'offline' });
  await fireEvent.press(screen.getByRole('button'));
  expect(open).toHaveBeenCalled();
});
