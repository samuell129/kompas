// The tick circle of a task in a list, a card or a board: done offers Undo, since the row leaves at once.
// Every change of a task's status goes through setTaskStatus, so a repeating one always makes its next.
import { dayKey, parseKey } from '../days/dates';
import type { RecordService } from '../records/records';
import { offerUndo, saveOrTell } from '../ui/notice';
import type { Task, TaskStatus } from './task';

/** "Thu 31 Dec", with the year when it is another one. */
export const nextLabel = (date: string, now: Date): string => {
  const d = parseKey(date);
  const day = d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '');
  return d.getFullYear() === now.getFullYear() ? day : `${day} ${d.getFullYear()}`;
};

/** Saves the status. A repeating task that gets done says when the next one is, with Undo. */
export function setStatus(
  records: RecordService,
  task: Pick<Task, 'id' | 'title' | 'status'>,
  status: TaskStatus,
  now: Date,
  { message = 'Task not saved', undo = false }: { message?: string; undo?: boolean } = {},
): Promise<boolean> {
  const today = dayKey(now);
  const key = task.id;
  return saveOrTell(
    message,
    async () => {
      const { next, wasDone } = await records.setTaskStatus(task.id, status, today);
      if (status !== 'done' || wasDone || !(next || undo)) return; // the second press of a double tap says nothing
      const back = () => void saveOrTell(message, () => records.setTaskStatus(task.id, task.status, today), { key });
      offerUndo(next ? `Done. Next one: ${nextLabel(next, now)}` : `Done: ${task.title}`, back);
    },
    { key },
  );
}

export const tickTask = (records: RecordService, task: Pick<Task, 'id' | 'title' | 'status'>, now: Date): void =>
  void setStatus(records, task, task.status === 'done' ? 'open' : 'done', now, { undo: true });
