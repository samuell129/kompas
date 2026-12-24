// The one thing on top of an area: today's daily note in Personal, the next deadline in Work. Shown on the area's own page
// and on the Areas page.
import { dayKey } from '../days/dates';
import { dayScore, type DayFields } from '../days/dayFields';
import type { Project } from '../projects/project';
import type { Habit } from '../settings/sharedSettings';
import { whenLabel } from '../tasks/TaskRow';
import { listGroup, type Task } from '../tasks/task';

export interface AreaHero {
  picture: string;
  kicker: string;
  title: string;
  sub?: string;
  href: string;
}

export function personalHero(now: Date, byKey: Map<string, DayFields>, tasks: Task[], habitList: Habit[]): AreaHero {
  const today = dayKey(now);
  const due = tasks.filter((x) => x.area === 'personal' && x.status !== 'done' && listGroup(x, now) === 'today').length;
  const habits = dayScore(byKey.get(today) ?? null, habitList, today);
  return {
    picture: 'JOURNAL.webp',
    kicker: 'Daily note',
    title: now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', ''),
    sub: `${habits.done} of ${habits.total} habits, ${due ? `${due} ${due === 1 ? 'task' : 'tasks'} today` : 'no tasks today'}`,
    href: `/day/${today}`,
  };
}

/** An area's active projects, the nearest date first, those without one last. */
export const activeProjects = (area: string, projects: Project[]): Project[] =>
  projects
    .filter((p) => p.area === area && p.status === 'active')
    .sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999') || a.name.localeCompare(b.name));

export function workHero(now: Date, projects: Project[]): AreaHero {
  const next = activeProjects('work', projects).find((p) => p.due);
  return {
    picture: 'PROJECTS.webp',
    kicker: 'Next deadline',
    title: next?.due ? whenLabel(next.due, now) : 'None',
    sub: next ? next.name : 'No project has a date',
    href: next ? `/project/${next.id}` : '/projects?area=work',
  };
}
