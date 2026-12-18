// Goals (spec 8.1, 8.15): what a goal file holds and the sums the goal screens show.
//
// A goal is goals/<slug of the name>.md with `type: goal` and these fields:
//   id (ULID), name, area: personal | work (old records may say god), year (2026), quarter ("2026-Q4"; none = whole year)
//   status: active | done | dropped, deadline ("YYYY-MM-DD"), why, measure
//   key results as keyed pairs `kr-<key>: text`, `krDone-<key>: true` (so two devices merge)
//   progress (0–100, used only when there are no key results), achieved ("YYYY-MM-DD", set when done)
import type { IndexEntry } from '../data/fileIndex';
import { withValue, type RecordFields } from '../records/records';
import type { Period } from '../reviews/period';
import { keyedItems, type ItemKeys, type ListItem } from '../tasks/lists';

export type GoalStatus = 'active' | 'done' | 'dropped';
export const GOAL_STATUSES: GoalStatus[] = ['active', 'done', 'dropped'];

export interface Goal {
  id: string;
  name: string;
  area?: string;
  year: number;
  quarter?: string;
  status: GoalStatus;
  deadline?: string;
  why?: string;
  measure?: string;
  keyResults: ListItem[];
  progress?: number;
  achieved?: string;
}

export const KR_KEYS: ItemKeys = { item: 'kr', done: 'krDone' };

const str = (v: unknown): string | undefined => (v === undefined || v === null || v === '' ? undefined : String(v));

export function toGoal(e: IndexEntry): Goal {
  const f = e.fields;
  const year = Number(f.year) || Number(String(f.created ?? '').slice(0, 4)) || new Date().getFullYear();
  const status = GOAL_STATUSES.includes(f.status as GoalStatus) ? (f.status as GoalStatus) : 'active';
  const progress = typeof f.progress === 'number' ? f.progress : str(f.progress) ? Number(f.progress) : undefined;
  return {
    id: String(f.id ?? ''),
    name: str(f.name)?.trim() || 'Untitled goal',
    area: str(f.area),
    year,
    quarter: /^\d{4}-Q[1-4]$/.test(String(f.quarter ?? '')) ? String(f.quarter) : undefined,
    status,
    deadline: str(f.deadline),
    why: str(f.why),
    measure: str(f.measure),
    keyResults: keyedItems(f, KR_KEYS),
    progress: progress !== undefined && Number.isFinite(progress) ? progress : undefined,
    achieved: str(f.achieved),
  };
}

/** Ticked key results ÷ all, as a whole percent; with none, the saved progress (0–100), else 0. */
export function goalProgress(g: Goal): number {
  if (g.keyResults.length) return Math.round((g.keyResults.filter((k) => k.done).length / g.keyResults.length) * 100);
  return Math.max(0, Math.min(100, Math.round(g.progress ?? 0)));
}

/** Sets the status; done records today as achieved (once), any other status clears it. */
export function withGoalStatus(fields: RecordFields, status: GoalStatus, today: string): RecordFields {
  const next: RecordFields = { ...fields, status };
  if (status === 'done') return next.achieved ? next : { ...next, achieved: today };
  return withValue(next, 'achieved', undefined);
}

const order = (g: Goal) => (g.quarter ? Number(g.quarter.slice(-1)) : 0);
const byPlace = (a: Goal, b: Goal) => order(a) - order(b) || a.name.localeCompare(b.name);

/** The year's goals: whole-year ones first, then Q1–Q4, each by name. */
export function goalsOfYear(goals: Goal[], year: number, area?: string): Goal[] {
  return goals.filter((g) => g.year === year && (!area || g.area === area)).sort(byPlace);
}

/** Goals a review covers: its year's goals (for a quarter, that quarter's and the whole-year ones), not dropped. */
export function goalsInPeriod(goals: Goal[], p: Period): Goal[] {
  const year = Number(p.start.slice(0, 4));
  return goalsOfYear(goals, year).filter((g) => g.status !== 'dropped' && (p.kind !== 'quarter' || !g.quarter || g.quarter === p.key));
}
