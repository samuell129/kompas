// "On this day" in the daily note (stage 13): one thing from a week, a month and a year ago. The first of:
// a journal answer, what was written at a habit, a note made that day. Private is never read.
import type { Habit, JournalQuestion } from '../settings/sharedSettings';
import { extractTitle } from '../model/note';
import { addDays, dayKey, parseKey } from './dates';
import { habitsOn, howKey, isDone, journalKey, type DayFields } from './dayFields';

export interface MemoryData {
  days: (key: string) => DayFields | null;
  habits: Habit[];
  questions: JournalQuestion[];
  notes: { localId: string; body: string; created: string }[];
  tasks: { title: string; status: string; completed?: string }[];
}

export interface Memory {
  key: string;
  label: string;
  date: string;
  /** What `text` is: the question, or what it was written at. */
  about?: string;
  text?: string;
  /** Set when the text is a note's title. */
  noteId?: string;
  /** "4 of 5 habits", "Done that day: …". */
  lines: string[];
}

/** The same day `n` months back; a shorter month gives its last day. */
function monthsBack(key: string, n: number): string {
  const d = parseKey(key);
  const last = new Date(d.getFullYear(), d.getMonth() - n + 1, 0);
  return dayKey(new Date(last.getFullYear(), last.getMonth(), Math.min(d.getDate(), last.getDate())));
}

const tidy = (v: unknown): string =>
  typeof v !== 'string'
    ? ''
    : v
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean)
        .join('\n');

const localDay = (iso: string): string => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : dayKey(d);
};

function written(key: string, fields: DayFields | null, d: MemoryData): Pick<Memory, 'about' | 'text' | 'noteId'> | null {
  if (fields) {
    const asked = d.questions.map((q) => ({ about: q.text, text: tidy(fields[journalKey(q.id)]) }));
    const known = new Set(d.questions.map((q) => journalKey(q.id)));
    const removed = Object.keys(fields)
      .filter((k) => k.startsWith('journal-') && !known.has(k))
      .map((k) => ({ about: 'Journal', text: tidy(fields[k]) }));
    const how = d.habits.map((h) => ({ about: h.howLabel?.trim() || h.name, text: tidy(fields[howKey(h.id)]) }));
    const first = [...asked, ...removed, ...how].find((x) => x.text);
    if (first) return first;
  }
  const note = d.notes.find((n) => localDay(n.created) === key);
  return note ? { about: 'Note', text: extractTitle(note.body) || 'Untitled', noteId: note.localId } : null;
}

function doneLine(key: string, tasks: MemoryData['tasks']): string | null {
  const names = tasks.filter((t) => t.status === 'done' && t.completed?.slice(0, 10) === key).map((t) => t.title);
  if (!names.length) return null;
  const more = names.length - 2;
  return `Done that day: ${more > 0 ? `${names.slice(0, 2).join(', ')} and ${more} more` : names.join(', ')}`;
}

export function memoriesOf(today: string, d: MemoryData): Memory[] {
  const spots: [string, string][] = [
    ['A week ago', addDays(today, -7)],
    ['A month ago', monthsBack(today, 1)],
    ['A year ago', monthsBack(today, 12)],
  ];
  return spots.flatMap(([label, key]) => {
    const fields = d.days(key);
    const habits = habitsOn(d.habits, key, fields);
    const done = habits.filter((h) => isDone(fields, h.id)).length;
    const text = written(key, fields, d);
    const lines = [done ? `${done} of ${habits.length} habits` : null, doneLine(key, d.tasks)].filter((l) => l !== null);
    if (!text && !lines.length) return [];
    const date = parseKey(key)
      .toLocaleDateString('en-GB', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        ...(key.slice(0, 4) === today.slice(0, 4) ? {} : { year: 'numeric' }),
      })
      .replace(',', '');
    return [{ key, label, date, ...text, lines }];
  });
}
