// The numbers the Health & Fitness hub and the routine screens show (spec 8.11, 8.12). Pure, so the
// screens only read the index and render. Workouts are days with the `workout` habit ticked; a
// workout task is a task with a `routine` field, and its result is on it once done.
import { addDays, parseKey } from '../days/dates';
import { isDone, type DayFields } from '../days/dayFields';
import type { Task } from '../tasks/task';

export const WORKOUT_HABIT = 'workout';

/** Spec 8.11: event titles with these words count as training (editable in Settings). */
export const TRAINING_WORDS = ['gym', 'workout', 'běh', 'plavání', 'jóga'];

const done = (byKey: Map<string, DayFields>, day: string) => isDone(byKey.get(day) ?? null, WORKOUT_HABIT);

function countBetween(byKey: Map<string, DayFields>, from: string, to: string): number {
  let n = 0;
  for (let d = from; d <= to; d = addDays(d, 1)) if (done(byKey, d)) n++;
  return n;
}

/** Workouts this week (from Monday), this month, in the last 30 days, and the streak (may start yesterday). */
export function workoutStats(byKey: Map<string, DayFields>, today: string): { week: number; month: number; d30: number; streak: number } {
  const monday = addDays(today, -((parseKey(today).getDay() + 6) % 7));
  let d = done(byKey, today) ? today : addDays(today, -1);
  let streak = 0;
  while (done(byKey, d)) {
    streak++;
    d = addDays(d, -1);
  }
  return {
    week: countBetween(byKey, monday, today),
    month: countBetween(byKey, `${today.slice(0, 8)}01`, today),
    d30: countBetween(byKey, addDays(today, -29), today),
    streak,
  };
}

export type Metric = 'weight' | 'sleep' | 'steps';

const valueOn = (byKey: Map<string, DayFields>, day: string, field: Metric): number | null => {
  const v = byKey.get(day)?.[field];
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
};

const average = (xs: (number | null)[]): number | null => {
  const ok = xs.filter((x): x is number => x !== null);
  return ok.length ? ok.reduce((a, b) => a + b, 0) / ok.length : null;
};

/**
 * Latest value (any day up to today), the average of the last 7 days, its change from the 7 days
 * before (null when either week has no value), and 14 daily bars, oldest first (null = no value).
 */
export function metricSummary(
  byKey: Map<string, DayFields>,
  field: Metric,
  today: string,
): { latest: number | null; avg7: number | null; change: number | null; bars: (number | null)[] } {
  const bars = Array.from({ length: 14 }, (_, i) => valueOn(byKey, addDays(today, i - 13), field));
  const latestDay = [...byKey.keys()]
    .filter((d) => d <= today && valueOn(byKey, d, field) !== null)
    .sort()
    .pop();
  const avg7 = average(bars.slice(7));
  const before = average(bars.slice(0, 7));
  return {
    latest: latestDay ? valueOn(byKey, latestDay, field) : null,
    avg7,
    change: avg7 !== null && before !== null ? Math.round((avg7 - before) * 10) / 10 : null,
    bars,
  };
}

const whenOf = (t: Task) => t.completed ?? t.planned ?? '';

/** Tasks with a routine (optionally this one), newest first by completed or planned date. */
export function workoutTasks(tasks: Task[], routineId?: string): Task[] {
  return tasks
    .filter((t) => t.routine && (routineId === undefined || t.routine === routineId))
    .sort((a, b) => whenOf(b).localeCompare(whenOf(a)));
}

/** How often a routine was done, its best AMRAP rounds, and its last 8 finished sessions. */
export function routineUse(tasks: Task[], routineId: string): { timesDone: number; bestRounds: number | null; last8: Task[] } {
  const finished = workoutTasks(tasks, routineId).filter((t) => t.status === 'done');
  const rounds = finished.map((t) => t.rounds).filter((r): r is number => typeof r === 'number');
  return { timesDone: finished.length, bestRounds: rounds.length ? Math.max(...rounds) : null, last8: finished.slice(0, 8) };
}

/** The last n workout days up to today: the habit ticked or a workout task finished, with its routine and notes. */
export function recentWorkouts(
  byKey: Map<string, DayFields>,
  tasks: Task[],
  routineName: (id: string) => string | undefined,
  today: string,
  n = 8,
): { day: string; routine?: string; notes?: string }[] {
  const routineOn = new Map<string, string>();
  for (const t of workoutTasks(tasks)) {
    if (t.status !== 'done' || !t.completed || t.completed > today || routineOn.has(t.completed)) continue;
    const name = routineName(t.routine!);
    if (name) routineOn.set(t.completed, name);
  }
  const daySet = new Set([...routineOn.keys(), ...[...byKey.keys()].filter((d) => d <= today && done(byKey, d))]);
  return [...daySet]
    .sort()
    .reverse()
    .slice(0, n)
    .map((day) => {
      const notes = String(byKey.get(day)?.[`how-${WORKOUT_HABIT}`] ?? '').trim();
      return { day, ...(routineOn.has(day) ? { routine: routineOn.get(day) } : {}), ...(notes ? { notes } : {}) };
    });
}

/** Whether an event's title contains one of the training words (any case). */
export function isTraining(title: string, words: string[]): boolean {
  const t = title.toLocaleLowerCase('cs');
  return words.some((w) => w.trim() !== '' && t.includes(w.trim().toLocaleLowerCase('cs')));
}
