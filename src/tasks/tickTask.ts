// The tick circle of a task in a list, a card or a board: done offers Undo, since the row leaves at once.
import { dayKey } from '../days/dates';
import type { RecordService } from '../records/records';
import { offerUndo, saveOrTell } from '../ui/notice';
import { withStatus, type Task } from './task';

export function tickTask(records: RecordService, task: Pick<Task, 'id' | 'title' | 'status'>, now: Date): void {
  const today = dayKey(now);
  const wasDone = task.status === 'done';
  const save = (status: Task['status']) => records.update(task.id, (f) => withStatus(f, status, today));
  const key = task.id;
  void saveOrTell(
    'Task not saved',
    async () => {
      await save(wasDone ? 'open' : 'done');
      if (!wasDone) offerUndo(`Done: ${task.title}`, () => void saveOrTell('Task not saved', () => save(task.status), { key }));
    },
    { key },
  );
}
