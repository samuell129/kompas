// The whole way: a sync that went through, the tasks in the index, the locked list at the helper.
import { act, waitFor } from '@testing-library/react-native';
import { Platform } from 'react-native';
import { useReminderKeeper } from '../../src/reminders/useReminderKeeper';
import { createSettingsService } from '../../src/settings/sharedSettings';
import { useSyncStatus } from '../../src/sync/syncStatus';
import { addTask, withRecords } from '../tasks/fixtures';

const mockClient = { setReminders: jest.fn(async (_: { at: number; body: string }[]) => undefined) };
jest.mock('../../src/calendar/EventsProvider', () => ({ useEventsActions: () => ({ client: mockClient }) }));
jest.mock('../../src/reminders/webPush', () => ({ encryptPush: async (m: string) => m }));
jest.mock('../../src/reminders/device', () => ({ keepDevice: async (list: unknown) => list }));

test('after each sync the helper gets the list as it is now', async () => {
  jest.replaceProperty(Platform, 'OS', 'web');
  const Keeper = () => {
    useReminderKeeper();
    return null;
  };
  let id = '';
  const { records } = await withRecords(
    async (r, store) => {
      id = await addTask(r, 'Call', { planned: '2126-12-09 10:00' });
      await createSettingsService(store).update({
        reminderDevices: [{ id: 'a', to: 'https://web.push.apple.com/a', p256dh: 'p', auth: 'a' }],
      });
    },
    <Keeper />,
  );
  const synced = (n: number) => act(async () => useSyncStatus.setState({ status: 'ok', lastSync: `s${n}` }));
  await act(async () => undefined);
  expect(mockClient.setReminders).not.toHaveBeenCalled();
  await synced(1);
  await waitFor(() => expect(mockClient.setReminders).toHaveBeenCalledTimes(1));
  const titles = () => mockClient.setReminders.mock.lastCall![0].map((i) => JSON.parse(i.body).notification.title);
  expect(titles()).toEqual(['Call']);
  await synced(2);
  expect(mockClient.setReminders).toHaveBeenCalledTimes(1);
  await act(async () => void (await records.setTaskStatus(id, 'done', '2026-12-31')));
  await synced(3);
  await waitFor(() => expect(mockClient.setReminders).toHaveBeenCalledTimes(2));
  expect(titles()).toEqual([]);
});
