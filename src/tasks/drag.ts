// Board drag helpers (spec 8.5): which column a point is over, and the status each column sets.
import type { Column, TaskStatus } from './task';

export interface ColumnRect {
  key: Column;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The column under the point (window coordinates), or null between or outside columns. */
export function columnAt(x: number, y: number, columns: ColumnRect[]): Column | null {
  const hit = columns.find((c) => x >= c.x && x <= c.x + c.width && y >= c.y && y <= c.y + c.height);
  return hit ? hit.key : null;
}

const STATUS: Record<Column, TaskStatus> = { todo: 'open', active: 'active', waiting: 'waiting', done: 'done' };

/** Dropping a card in a column sets this status (Done also sets `completed`, see withStatus). */
export const statusForColumn = (col: Column): TaskStatus => STATUS[col];

export const COLUMNS: { key: Column; title: string }[] = [
  { key: 'todo', title: 'To do' },
  { key: 'active', title: 'In progress' },
  { key: 'waiting', title: 'Waiting' },
  { key: 'done', title: 'Done' },
];
