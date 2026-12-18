// Projects (spec 8.6): what a project file holds and the sums every project screen shows.
//
// A project is projects/<slug of the name>.md with `type: project` and these fields:
//   id (ULID), name, status: active | on hold | done, area: personal | work (old records may say god)
//   start, due ("YYYY-MM-DD"), goal (text)
//   milestones (list of {id, name, date, done}), budget (list of {id, item, price, status: Planned | Ordered | Paid})
//   A row's id (ULID) keeps a change on the right row when another device changed the list meanwhile;
//   rows from older files have none until the list is next written, and are found by their content.
//   currency (default "Kč"), finished ("YYYY-MM-DD", set when the status turns done)
// The notes are the file's body. A task belongs to a project by its `project` field (the project's id).
import type { IndexEntry } from '../data/fileIndex';
import { newUlid } from '../model/note';
import type { RecordFields } from '../records/records';
import { isOverdue, type Task } from '../tasks/task';

export type ProjectStatus = 'active' | 'on hold' | 'done';
export type BudgetStatus = 'Planned' | 'Ordered' | 'Paid';

export interface Milestone {
  id?: string;
  name: string;
  date?: string;
  done: boolean;
}

export interface BudgetItem {
  id?: string;
  item: string;
  price: number;
  status: BudgetStatus;
}

export interface Project {
  id: string;
  name: string;
  status: ProjectStatus;
  area?: string;
  start?: string;
  due?: string;
  finished?: string;
  /** The day the file was last changed (YYYY-MM-DD). */
  updated?: string;
  goal?: string;
  milestones: Milestone[];
  budget: BudgetItem[];
  currency: string;
  body: string;
  path: string;
}

const str = (v: unknown): string | undefined => (v === undefined || v === null || v === '' ? undefined : String(v));
const objects = (v: unknown): Record<string, unknown>[] =>
  Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => typeof x === 'object' && x !== null) : [];
const BUDGET_STATUSES: BudgetStatus[] = ['Planned', 'Ordered', 'Paid'];
const idOf = (o: Record<string, unknown>): { id?: string } => (str(o.id) ? { id: str(o.id) } : {});

/** Sets the status; done records the day it finished (once), any other status forgets it. */
export function withProjectStatus(fields: RecordFields, status: ProjectStatus, today: string): RecordFields {
  const next: RecordFields = { ...fields, status };
  if (status === 'done') return next.finished ? next : { ...next, finished: today };
  delete next.finished;
  return next;
}

/** Every row with an id: rows from older files get one when the list is written. */
export const withIds = <T extends { id?: string }>(list: T[]): T[] => list.map((x) => (x.id ? x : { id: newUlid(), ...x }));

/**
 * Changes the row `row` (as shown on screen) in the list as it is now: found by its id, or for a
 * row without one by its content, so a row added or removed meanwhile never shifts the change onto
 * another. A row that is gone is left gone; `fn` returning null removes the row.
 */
export function changeRow<T extends { id?: string }>(list: T[], row: T, fn: (x: T) => T | null): T[] {
  const content = (x: T) => JSON.stringify({ ...x, id: undefined });
  const i = row.id ? list.findIndex((x) => x.id === row.id) : list.findIndex((x) => content(x) === content(row));
  if (i < 0) return list;
  const next = fn(list[i]);
  return next ? list.map((x, j) => (j === i ? next : x)) : [...list.slice(0, i), ...list.slice(i + 1)];
}

/** The milestones list as stored in a file (anything unreadable is skipped). */
export const milestonesOf = (v: unknown): Milestone[] =>
  objects(v).map((m) => ({
    ...idOf(m),
    name: String(m.name ?? ''),
    ...(str(m.date) ? { date: str(m.date) } : {}),
    done: m.done === true,
  }));

/** The budget list as stored in a file; an unknown status reads as Planned. */
export const budgetOf = (v: unknown): BudgetItem[] =>
  objects(v).map((b) => ({
    ...idOf(b),
    item: String(b.item ?? ''),
    price: typeof b.price === 'number' && Number.isFinite(b.price) ? b.price : Number(b.price) || 0,
    status: BUDGET_STATUSES.includes(b.status as BudgetStatus) ? (b.status as BudgetStatus) : 'Planned',
  }));

/** "1 750 Kč": thousands split by a space, cents only when there are some. */
/**
 * A typed price: spaces are ignored; with both "." and "," the later one is the decimal mark
 * ("1.234,50" and "1,234.50" are 1234.5); a lone "," is the decimal mark. NaN when it is not a number.
 */
export function parsePrice(v: string): number {
  let s = v.replace(/\s/g, '');
  if (!s) return NaN;
  const dot = s.lastIndexOf('.');
  const comma = s.lastIndexOf(',');
  if (dot >= 0 && comma >= 0) s = dot > comma ? s.replace(/,/g, '') : s.replace(/\./g, '').replace(',', '.');
  else s = s.replace(',', '.');
  return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
}

export function money(n: number, currency: string): string {
  const [whole, cents] = Math.abs(n).toFixed(2).split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${n < 0 ? '−' : ''}${grouped}${cents === '00' ? '' : `,${cents}`} ${currency}`;
}

export function toProject(e: IndexEntry): Project {
  const f = e.fields;
  const status = str(f.status);
  return {
    id: String(f.id ?? e.path),
    name: str(f.name)?.trim() || 'Untitled project',
    status: status === 'on hold' || status === 'done' ? status : 'active',
    area: str(f.area),
    start: str(f.start),
    due: str(f.due),
    finished: str(f.finished),
    updated: str(f.updated)?.slice(0, 10),
    goal: str(f.goal),
    milestones: milestonesOf(f.milestones),
    budget: budgetOf(f.budget),
    currency: str(f.currency) ?? 'Kč',
    body: e.body,
    path: e.path,
  };
}

export const tasksOf = (p: Project, tasks: Task[]): Task[] => tasks.filter((t) => t.project === p.id);

/** Done tasks out of all the project's tasks; 0 % when it has none. */
export function projectProgress(p: Project, tasks: Task[]): { done: number; total: number; percent: number } {
  const mine = tasksOf(p, tasks);
  const done = mine.filter((t) => t.status === 'done').length;
  return { done, total: mine.length, percent: mine.length ? Math.round((done / mine.length) * 100) : 0 };
}

/** The 3 open tasks to do next: overdue first, then by due date, then by planned date, then by title. */
export function nextUp(p: Project, tasks: Task[], now: Date): Task[] {
  // Tasks without a date sort after the dated ones ('~' comes after every digit).
  const key = (t: Task) => [isOverdue(t, now) ? 0 : 1, t.due ?? '~', t.planned ?? '~', t.title.toLowerCase()] as const;
  return tasksOf(p, tasks)
    .filter((t) => t.status !== 'done')
    .sort((a, b) => {
      const ka = key(a);
      const kb = key(b);
      for (let i = 0; i < ka.length; i++) if (ka[i] !== kb[i]) return ka[i] < kb[i] ? -1 : 1;
      return 0;
    })
    .slice(0, 3);
}

/** Everything in the budget, what is paid, and what is left to pay (ordered + planned). */
export function budgetTotals(p: Project): { total: number; paid: number; left: number } {
  const total = p.budget.reduce((sum, b) => sum + b.price, 0);
  const paid = p.budget.filter((b) => b.status === 'Paid').reduce((sum, b) => sum + b.price, 0);
  return { total, paid, left: total - paid };
}
