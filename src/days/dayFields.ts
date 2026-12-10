// What a day file holds, field by field (spec 8.1). Every tick, text and number is its OWN
// frontmatter field, never a list: the sync merge compares fields one by one, so ticking Bible on
// the iPhone and Journal on the PC on the same day merges instead of becoming a conflict (spec 5.3).
//
//   habit-<habitId>: true          a habit ticked (absent = not ticked)
//   how-<habitId>: "text"          "how I completed it" (Bible's is "Text I read")
//   vitamin-<slug>: true           a vitamin taken; slug = name lower-cased, no diacritics, "-" for the rest
//                                  (names that slug alike, or not at all, get a code added: vitaminKey)
//   journal-<questionId>: "text"   a journal answer, by question id (rewording keeps answers)
//   weight: 80.5 (kg) · sleep: 7.5 (h) · steps: 9000
//   verse: "text"                  the verse of the day as saved (does not start the day)
//
// An empty value (false, '', null, undefined) is never written: the field is removed instead.
import type { Habit } from '../settings/sharedSettings';

export type DayFields = Record<string, unknown>;

export const habitKey = (habitId: string) => `habit-${habitId}`;
export const howKey = (habitId: string) => `how-${habitId}`;
export const journalKey = (questionId: string) => `journal-${questionId}`;

/** Lower-case letters and digits joined by "-", accents dropped: "Železo B12" → "zelezo-b12". */
export function slug(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '') // drop the accents: Železo → Zelezo
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

/** A short, fixed code for a text (FNV-1a, base 36). */
function shortHash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(36);
}

/**
 * A vitamin's tick field, `vitamin-<slug>`. Day files keep ticks by it, so it never changes for a
 * vitamin whose slug is its own. Names that slug alike ("Zinek" and "zinek") would share one tick:
 * the first of them by name keeps the plain key and the others add a code made from their exact
 * name; a name with no letters or digits (all emoji) always gets that code. Neither depends on the
 * order of `all` (the vitamins list), so moving a vitamin keeps its ticks.
 */
export function vitaminKey(name: string, all: string[] = [name]): string {
  const s = slug(name);
  if (!s) return `vitamin-${shortHash(name)}`;
  const first = all.filter((v) => slug(v) === s).sort()[0] ?? name;
  return name === first || first > name ? `vitamin-${s}` : `vitamin-${s}-${shortHash(name)}`;
}

/** `base`, or `base-2`, `base-3`… — the first one not in `taken`. */
export function uniqueId(base: string, taken: string[]): string {
  const root = base || 'item';
  if (!taken.includes(root)) return root;
  let n = 2;
  while (taken.includes(`${root}-${n}`)) n++;
  return `${root}-${n}`;
}

const isEmpty = (v: unknown) => v === false || v === '' || v === null || v === undefined;

/** A copy of `fields` with `key` set to `value`, or removed when the value is empty. */
export function withField(fields: DayFields, key: string, value: unknown): DayFields {
  const next = { ...fields };
  if (isEmpty(value)) delete next[key];
  else next[key] = value;
  return next;
}

export const isDone = (fields: DayFields | null, habitId: string): boolean => fields?.[habitKey(habitId)] === true;

/** Habits shown today: not retired, in the list's order. */
export const activeHabits = (habits: Habit[]): Habit[] => habits.filter((h) => !h.retired);

/** A day counts as started once a habit, a number or a typed field is set; the verse alone does not. */
export function dayStarted(fields: DayFields | null): boolean {
  if (!fields) return false;
  return Object.entries(fields).some(([key, value]) => {
    if (key === 'weight' || key === 'sleep' || key === 'steps') return typeof value === 'number';
    if (key.startsWith('habit-')) return value === true;
    if (key.startsWith('how-') || key.startsWith('vitamin-') || key.startsWith('journal-')) return !isEmpty(value);
    return false;
  });
}

/** Ticked active habits; `percent` is null for a day that has not started (shown as "–"). */
export function dayScore(fields: DayFields | null, habits: Habit[]): { done: number; total: number; percent: number | null } {
  const active = activeHabits(habits);
  const done = active.filter((h) => isDone(fields, h.id)).length;
  const total = active.length;
  const percent = dayStarted(fields) && total > 0 ? Math.round((done / total) * 100) : null;
  return { done, total, percent };
}
