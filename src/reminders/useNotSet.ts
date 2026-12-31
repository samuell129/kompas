import { useRecordList } from '../records/useRecords';
import { useSharedSettings } from '../settings/useSharedSettings';
import { useSyncStatus } from '../sync/syncStatus';
import { toTask } from '../tasks/task';
import { keeper } from './keeper';

/** Reminders (of one task, or all) that are not set yet because Kompas is offline; 0 while it can still send them. */
export function useNotSet(taskId?: string): number {
  const entries = useRecordList('tasks');
  const { reminders } = useSharedSettings();
  const { status } = useSyncStatus();
  if (status !== 'offline') return 0;
  const tasks = entries.filter((e) => !taskId || e.fields.id === taskId).map(toTask);
  return keeper.notSet(tasks, taskId ? { ...reminders, morning: false } : reminders, new Date());
}
