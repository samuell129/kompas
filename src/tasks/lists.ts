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

/** The field-name prefixes of a keyed list: `<item>-<key>: text` and `<done>-<key>: true`. */
export interface ItemKeys {
  item: string;
  done: string;
}
const LIST_KEYS: ItemKeys = { item: 'item', done: 'done' };
/** A task's checklist uses the same pattern: `check-<key>: text`, `checked-<key>: true`. */
export const CHECK_KEYS: ItemKeys = { item: 'check', done: 'checked' };

/** Every item in the order it was added. */
export function keyedItems(fields: RecordFields, keys: ItemKeys = LIST_KEYS): ListItem[] {
  const prefix = `${keys.item}-`;
  return Object.keys(fields)
    .filter((k) => k.startsWith(prefix))
    .sort()
    .map((k) => {
      const key = k.slice(prefix.length);
      return { key, text: String(fields[k]), done: fields[`${keys.done}-${key}`] === true };
    });
}

/** Open items first, then done ones; each in the order they were added. */
export function listItems(fields: RecordFields): ListItem[] {
  const items = keyedItems(fields);
  return [...items.filter((i) => !i.done), ...items.filter((i) => i.done)];
}

export function addItem(fields: RecordFields, text: string, key: string = newUlid(), keys: ItemKeys = LIST_KEYS): RecordFields {
  return { ...fields, [`${keys.item}-${key}`]: text };
}

export function tickItem(fields: RecordFields, key: string, done: boolean, keys: ItemKeys = LIST_KEYS): RecordFields {
  const next = { ...fields };
  if (done) next[`${keys.done}-${key}`] = true;
  else delete next[`${keys.done}-${key}`];
  return next;
}

/** The field that holds an item's text. */
export const itemKey = (key: string, keys: ItemKeys = LIST_KEYS): string => `${keys.item}-${key}`;

/** Changes an item's text; an item removed meanwhile (on another device) stays removed. */
export function renameItem(fields: RecordFields, key: string, text: string, keys: ItemKeys = LIST_KEYS): RecordFields {
  return `${keys.item}-${key}` in fields ? { ...fields, [`${keys.item}-${key}`]: text } : fields;
}

export function removeItem(fields: RecordFields, key: string, keys: ItemKeys = LIST_KEYS): RecordFields {
  const next = { ...fields };
  delete next[`${keys.item}-${key}`];
  delete next[`${keys.done}-${key}`];
  return next;
}
