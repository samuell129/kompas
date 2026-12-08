// Quick tasks and To buy (spec 8.5 "To-do"): two fixed files, lists/quick-tasks.md and
// lists/to-buy.md. Each item is its own pair of fields, `item-<key>: text` and `done-<key>: true`,
// like the ticks in a day file, so one device ticking Milk while the other adds Bread merges
// instead of becoming a conflict (5.3). Keys are ULIDs, so sorting them keeps the order items were added.
import { newUlid } from '../model/note';
import type { RecordFields } from '../records/records';

export const LISTS = [
  { id: 'quick-tasks', name: 'Quick tasks' },
  { id: 'to-buy', name: 'To buy' },
] as const;
export type ListId = (typeof LISTS)[number]['id'];

export const listPath = (id: ListId): string => `lists/${id}.md`;

export interface ListItem {
  key: string;
  text: string;
  done: boolean;
}

/** Open items first, then done ones; each in the order they were added. */
export function listItems(fields: RecordFields): ListItem[] {
  const items = Object.keys(fields)
    .filter((k) => k.startsWith('item-'))
    .sort()
    .map((k) => {
      const key = k.slice('item-'.length);
      return { key, text: String(fields[k]), done: fields[`done-${key}`] === true };
    });
  return [...items.filter((i) => !i.done), ...items.filter((i) => i.done)];
}

export function addItem(fields: RecordFields, text: string, key: string = newUlid()): RecordFields {
  return { ...fields, [`item-${key}`]: text };
}

export function tickItem(fields: RecordFields, key: string, done: boolean): RecordFields {
  const next = { ...fields };
  if (done) next[`done-${key}`] = true;
  else delete next[`done-${key}`];
  return next;
}

export function removeItem(fields: RecordFields, key: string): RecordFields {
  const next = { ...fields };
  delete next[`item-${key}`];
  delete next[`done-${key}`];
  return next;
}
