// The numbers the area hubs show (spec 8.8, 8.9): the day streak, journal answers, counts per area,
// and the week's events. Pure, so the screens only read the index and render.
import { eventDays, type CalEvent } from '../calendar/event';
import { addDays } from '../days/dates';
import { dayStarted, journalKey, type DayFields } from '../days/dayFields';
import type { Goal } from '../goals/goal';
import type { Project } from '../projects/project';
import type { JournalQuestion } from '../settings/sharedSettings';
import { listGroup, type Task } from '../tasks/task';

/** Started days in a row, counting back from today, or from yesterday when today hasn't started yet. */
/** The streak as words: "3-day streak", or "No streak yet" rather than "0-day streak". */
export const streakText = (n: number) => (n > 0 ? `${n}-day streak` : 'No streak yet');

export function dayStreak(byKey: Map<string, DayFields>, today: string): number {
  let day = dayStarted(byKey.get(today) ?? null) ? today : addDays(today, -1);
  let n = 0;
  while (dayStarted(byKey.get(day) ?? null)) {
    n++;
    day = addDays(day, -1);
  }
  return n;
}

/** Questions with a non-blank answer that day. */
export function journalAnswered(fields: DayFields | null, questions: JournalQuestion[]): number {
  return questions.filter((q) => String(fields?.[journalKey(q.id)] ?? '').trim() !== '').length;
}

/** One area's counts: active goals of this year, open and overdue tasks, active projects. */
export function areaCounts(
  area: string,
  tasks: Task[],
  projects: Project[],
  goals: Goal[],
  now: Date,
): { goals: number; openTasks: number; overdue: number; projects: number } {
  const open = tasks.filter((t) => t.area === area && t.status !== 'done');
  return {
    goals: goals.filter((g) => g.area === area && g.year === now.getFullYear() && g.status === 'active').length,
    openTasks: open.length,
    overdue: open.filter((t) => listGroup(t, now) === 'overdue').length,
    projects: projects.filter((p) => p.area === area && p.status === 'active').length,
  };
}

/** Events touching today … today + days − 1 that `keep` accepts, by start. */
export function upcomingEvents(events: CalEvent[], today: string, days: number, keep: (e: CalEvent) => boolean): CalEvent[] {
  const last = addDays(today, days - 1);
  return events
    .filter((e) => keep(e) && eventDays(e).some((d) => d >= today && d <= last))
    .sort((a, b) => a.start.localeCompare(b.start) || a.title.localeCompare(b.title));
}
