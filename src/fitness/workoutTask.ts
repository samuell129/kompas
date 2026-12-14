// A workout is a task with a `routine` field (spec 8.1, 8.3, 8.12). Choosing a routine for a day
// creates that day's workout task, or moves the one already there, so a day has one planned workout.
import type { RecordService } from '../records/records';
import { dateOf, DURATIONS, type Task } from '../tasks/task';
import { estimateMinutes, type Routine } from './routine';

/** The nearest standard task length at or above the estimate (15 … 480 minutes). */
export const durationFor = (minutes: number): number => DURATIONS.find((d) => d >= minutes) ?? DURATIONS[DURATIONS.length - 1];

/** The day's workout task: an open one planned that day, else one finished that day. */
export function workoutOn(all: Task[], day: string): Task | undefined {
  const that = all.filter((t) => t.routine && ((t.planned && dateOf(t.planned) === day) || t.completed === day));
  return that.find((t) => t.status !== 'done') ?? that.find((t) => t.status === 'done');
}

/** Plans `routine` on `day` (at `time`, "HH:mm", when given): moves the day's open workout task, else creates one. */
export async function planWorkout(records: RecordService, all: Task[], day: string, routine: Routine, time?: string): Promise<string> {
  const planned = time ? `${day} ${time}` : day;
  const fields = { title: routine.name, routine: routine.id, planned, duration: durationFor(estimateMinutes(routine.exercises)) };
  const open = workoutOn(all, day);
  if (open && open.status !== 'done') {
    await records.update(open.id, (f) => ({ ...f, ...fields }));
    return open.id;
  }
  return records.create('tasks', 'task', routine.name, { ...fields, status: 'open', priority: 'normal', area: 'personal' });
}
