// Keeps the PC app's list as it should be: sent after every change, also offline, and looked at again after each sync
// (new mornings come in as days pass).
import { useEffect, useRef } from 'react';
import { router, type Href } from 'expo-router';
import { useRecordList } from '../records/useRecords';
import { useSharedSettings } from '../settings/useSharedSettings';
import { useSyncStatus } from '../sync/syncStatus';
import { toTask } from '../tasks/task';
import { pcBridge, pcList, usePcRemindersOn } from './pcReminders';
import { planReminders } from './plan';

export function usePcReminders(): void {
  const entries = useRecordList('tasks');
  const { reminders } = useSharedSettings();
  const { lastSync } = useSyncStatus();
  const on = usePcRemindersOn();
  const sent = useRef('');
  useEffect(() => {
    const bridge = pcBridge();
    if (!bridge) return;
    const list = on ? pcList(planReminders(entries.map(toTask), reminders, new Date())) : [];
    const text = JSON.stringify(list);
    if (text === sent.current) return;
    sent.current = text;
    bridge.set(list);
  }, [entries, reminders, on, lastSync]);

  // A click on a reminder: Kompas goes there by itself, nothing being written is lost.
  useEffect(
    () =>
      pcBridge()?.onOpen((path) => {
        if (/^\/(?!\/)/.test(path)) router.navigate(path as Href);
      }),
    [],
  );
}
