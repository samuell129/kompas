// The groups of Tasks' "By area" view (A3 Gallery, step 5).
import { AREAS } from '../settings/sharedSettings';
import { dateOf, timeOf, type Task } from './task';

export interface AreaGroup {
  /** The area's id; 'none' for tasks without one. */
  id: string;
  name: string;
  tasks: Task[];
}

const NO_AREA = { id: 'none', name: 'No area' };
const RANK: Record<string, number> = { high: 0, normal: 1, low: 2 };
const LAST = '~'; // after every digit

/** By date (the due one, else the planned one), then time, priority and name; without a date last. */
function byDate(a: Task, b: Task): number {
  const key = (t: Task) => {
    const when = t.due ?? t.planned;
    return when ? `${dateOf(when)} ${timeOf(when) ?? LAST}` : LAST;
  };
  const [x, y] = [key(a), key(b)];
  if (x !== y) return x < y ? -1 : 1;
  return (RANK[a.priority] ?? 1) - (RANK[b.priority] ?? 1) || a.title.localeCompare(b.title, 'cs');
}

/** The areas that have a task, in their own order, then the tasks without one (or with one Kompas does not know). */
export function tasksByArea(tasks: Task[]): AreaGroup[] {
  const known = new Set<string>(AREAS.map((a) => a.id));
  return [...AREAS.map(({ id, name }) => ({ id, name })), NO_AREA]
    .map((g) => ({ ...g, tasks: tasks.filter((t) => (t.area && known.has(t.area) ? t.area : NO_AREA.id) === g.id).sort(byDate) }))
    .filter((g) => g.tasks.length > 0);
}

/** Side by side when there is room: the first two groups, and any other under the shorter column. */
export function areaColumns(groups: AreaGroup[], two: boolean): AreaGroup[][] {
  if (!two || groups.length < 2) return groups.length ? [groups] : [];
  const columns: AreaGroup[][] = [[groups[0]], [groups[1]]];
  const height = (c: AreaGroup[]) => c.reduce((s, g) => s + g.tasks.length + 2, 0);
  for (const g of groups.slice(2)) (height(columns[0]) <= height(columns[1]) ? columns[0] : columns[1]).push(g);
  return columns;
}
