// A repeating task (stage 13). Only the next one exists: when it is done, a clean copy takes the next
// date and the done one stays as history. Fields:
//   repeat: the rule (src/days/repeat.ts), repeatFrom: "done" to count from the day it was done
//   repeatOf: the id of the done task a copy was made from
import { afterDate, parseRepeat } from '../days/repeat';
import { addDays, parseKey } from '../days/dates';
import { withoutOwn } from '../reminders/own';
import type { RecordFields } from '../records/records';

const text = (v: unknown) => (typeof v === 'string' ? v : '');
const isRepeating = (f: RecordFields) => parseRepeat(f.repeat) !== undefined;

/** The due (or else planned) day of the one after this; undefined when the task does not repeat. */
export function nextDate(f: RecordFields, today: string): string | undefined {
  const rule = parseRepeat(f.repeat);
  if (!rule) return undefined;
  const date = (text(f.due) || text(f.planned)).slice(0, 10);
  return afterDate(rule, date, today, f.repeatFrom === 'done');
}

// What belongs to the one that was done: its result, focus time, calendar event, files and what it waited for.
const OWN = new Set([
  'completed',
  'focusMinutes',
  'focusLast',
  'eventId',
  'eventCalendar',
  'minutes',
  'rounds',
  'setsLog',
  'done',
  'dependsOn',
  'conflictOf',
  'repeatOf',
]);
const isOwn = (k: string) => OWN.has(k) || k.startsWith('checked-') || k.startsWith('file-');

/** The same day kept apart: with a due and a planned day, both move by the same number of days. */
export function moved(f: RecordFields, date: string): RecordFields {
  const due = text(f.due);
  const planned = text(f.planned);
  f = withoutOwn(f); // the reminder's rule goes along, a time of its own does not
  if (!due) return { ...f, planned: undefined, [planned ? 'planned' : 'due']: date + planned.slice(10) };
  const next: RecordFields = { ...f, due: date + due.slice(10) };
  if (planned) {
    const gap = Math.round((parseKey(planned.slice(0, 10)).getTime() - parseKey(due.slice(0, 10)).getTime()) / 86_400_000);
    next.planned = Number.isFinite(gap) ? addDays(date, gap) + planned.slice(10) : undefined;
  }
  return next;
}

/** The fields of the next one. */
export function nextFields(f: RecordFields, date: string): RecordFields {
  const kept = Object.fromEntries(Object.entries(f).filter(([k]) => !isOwn(k)));
  return { ...moved(kept, date), status: 'open' };
}

/** This one left out: the task itself moves on, with its ticks and event cleared. */
export function skipped(f: RecordFields, date: string): RecordFields {
  const kept = Object.fromEntries(Object.entries(f).filter(([k]) => !k.startsWith('checked-') && k !== 'eventId' && k !== 'eventCalendar'));
  return { ...moved(kept, date), status: 'open' };
}

/** The id of the next one. Made from the first task's id and the date, so two devices that tick it offline make the same file. */
export const nextId = (id: string, date: string) => `${id.replace(/-\d{8}$/, '')}-${date.replace(/-/g, '')}`;

export { isRepeating };
