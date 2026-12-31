// Runs the keeper after every sync that went through, so the list is made from what is in OneDrive now.
import { useEffect, useEffectEvent } from 'react';
import { Platform } from 'react-native';
import { useEventsActions } from '../calendar/EventsProvider';
import { useSettings } from '../notes/NotesContext';
import { useRecordList } from '../records/useRecords';
import { useSharedSettings } from '../settings/useSharedSettings';
import { useSyncStatus } from '../sync/syncStatus';
import { toTask } from '../tasks/task';
import { keepDevice } from './device';
import { keeper } from './keeper';

export function useReminderKeeper(): void {
  const { client } = useEventsActions();
  const entries = useRecordList('tasks');
  const { reminders, reminderDevices } = useSharedSettings();
  const settings = useSettings();
  const { lastSync } = useSyncStatus();
  const run = useEffectEvent(async () => {
    if (!client) return;
    // Turned on before, or the browser gave a new address: the devices' list follows.
    const devices = await keepDevice(reminderDevices, (change) => settings.update((s) => ({ reminderDevices: change(s.reminderDevices) })));
    await keeper.keep((items) => client.setReminders(items), entries.map(toTask), reminders, devices, new Date());
  });
  useEffect(() => {
    if (Platform.OS === 'web' && lastSync) run().catch(() => undefined);
  }, [lastSync]);
}
