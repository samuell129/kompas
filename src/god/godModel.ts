// Stage 6, God (spec 8.14): the records of the God collection and the pure rules its pages use.
// Each record is one file in a folder under god/, with flat fields so two devices editing different
// fields merge (5.3); free text (lyrics, a reflection, a lesson's story) is the body.
import type { IndexEntry } from '../data/fileIndex';
import { addDays, parseKey } from '../days/dates';
import { isDone, type DayFields } from '../days/dayFields';
import { fold } from '../notes/noteSearch';

export const GOD_FOLDERS = {
  verses: 'god/verses',
  studies: 'god/studies',
  reflections: 'god/reflections',
  songs: 'god/songs',
  setlists: 'god/setlists',
  lessons: 'god/lessons',
  kd: 'god/kd',
} as const;
export type GodFolder = (typeof GOD_FOLDERS)[keyof typeof GOD_FOLDERS];

export const BIBLE_HABIT = 'bible';

/** Spec 8.14: church events in the calendars are found by these title words. */
export const CHURCH_WORDS = ['bohoslužba', 'bohosluzba', 'chvály', 'chvaly', 'worship', 'sbor', 'školka', 'skolka', 'mládež', 'kd '];

const str = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
const strs = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.trim() !== '') : []);
const objs = (v: unknown): Record<string, unknown>[] =>
  Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)) : [];
/** An object's string fields only, empty ones left out. */
const pick = <K extends string>(o: Record<string, unknown>, keys: readonly K[]): Partial<Record<K, string>> => {
  const out: Partial<Record<K, string>> = {};
  for (const k of keys) {
    const v = typeof o[k] === 'number' ? String(o[k]) : str(o[k]);
    if (v) out[k] = v;
  }
  return out;
};

interface Base {
  id: string;
  name: string;
  body: string;
  localId: string;
}
const base = (e: IndexEntry, fallback: string): Base => ({
  id: String(e.fields.id ?? e.localId),
  name: str(e.fields.name) ?? fallback,
  body: e.body,
  localId: e.localId,
});

// ------------------------------------------------------------------ Bible verses and studies
export interface Verse extends Base {
  ref?: string;
  date?: string;
  theme?: string;
}
export const toVerse = (e: IndexEntry): Verse => ({
  ...base(e, str(e.fields.ref) ?? 'Verse'),
  ref: str(e.fields.ref),
  date: str(e.fields.date),
  theme: str(e.fields.theme),
});

export interface Study extends Base {
  ref?: string;
}
export const toStudy = (e: IndexEntry): Study => ({ ...base(e, 'Untitled study'), ref: str(e.fields.ref) });

// ------------------------------------------------------------------ Zamyšlení
export const KINDS = [
  { value: 'devotional', label: 'Devotional' },
  { value: 'sermon', label: 'Sermon' },
  { value: 'topic', label: 'Topic' },
] as const;
export type Kind = (typeof KINDS)[number]['value'];

export interface Reflection extends Base {
  kind: Kind;
  ref?: string;
  readOn?: string;
}
export const toReflection = (e: IndexEntry): Reflection => {
  const k = e.fields.kind;
  return {
    ...base(e, 'Untitled reflection'),
    kind: KINDS.some((x) => x.value === k) ? (k as Kind) : 'devotional',
    ref: str(e.fields.ref),
    readOn: str(e.fields.readOn),
  };
};

/** One per day, cycling: the same all day, the next one tomorrow. */
export function reflectionOfDay<T>(list: T[], today: string): T | undefined {
  if (!list.length) return undefined;
  const dayNo = Math.floor(parseKey(today).getTime() / 864e5);
  return list[((dayNo % list.length) + list.length) % list.length];
}

export const readingMinutes = (body: string): number => Math.max(1, Math.ceil(body.split(/\s+/).filter(Boolean).length / 200));

/** The body's first text line, markdown marks dropped. */
export const firstLine = (body: string): string =>
  body
    .split('\n')
    .map((l) => l.replace(/^#+\s*|^>\s*|[*_`[\]]/g, '').trim())
    .find(Boolean) ?? '';

/** "„Text.“ Izajáš 41:10" → { text, ref }; text without quote marks stays whole. */
export function splitVerse(s: string): { text: string; ref: string } {
  const m = /^\s*[„"“](.*)[“"”]\s*(.*)$/s.exec(s);
  return m ? { text: m[1].trim(), ref: m[2].trim() } : { text: s.trim(), ref: '' };
}

// ------------------------------------------------------------------ Bible reading
export function bibleWeek(byKey: Map<string, DayFields>, today: string): { days: { key: string; done: boolean }[]; streak: number } {
  const done = (d: string) => isDone(byKey.get(d) ?? null, BIBLE_HABIT);
  const monday = addDays(today, -((parseKey(today).getDay() + 6) % 7));
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i)).map((key) => ({ key, done: done(key) }));
  let d = done(today) ? today : addDays(today, -1);
  let streak = 0;
  while (done(d)) {
    streak++;
    d = addDays(d, -1);
  }
  return { days, streak };
}

export function isChurchEvent(title: string, words: string[]): boolean {
  const t = fold(` ${title} `);
  return words.some((w) => w.trim() && t.includes(fold(w)));
}

// ------------------------------------------------------------------ Worship
export const LANGS = ['cs', 'sk', 'en'] as const;

export interface Song extends Base {
  author?: string;
  key?: string;
  tempo?: string;
  time?: string;
  lang?: string;
  style?: string;
  pace?: string;
  themes: string[];
  use?: string;
  verse?: string;
  order?: string;
  favourite: boolean;
  youtube?: string;
  pdf?: string;
  pptx?: string;
}
export const toSong = (e: IndexEntry): Song => {
  const f = e.fields;
  return {
    ...base(e, 'Untitled song'),
    ...pick(f, ['author', 'key', 'tempo', 'time', 'lang', 'style', 'pace', 'use', 'verse', 'order', 'youtube', 'pdf', 'pptx'] as const),
    themes: strs(f.themes),
    favourite: f.favourite === true,
  };
};

export function songMatches(s: Song, query: string): boolean {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = fold([s.name, s.author ?? '', ...s.themes].join(' '));
  return words.every((w) => hay.includes(w));
}

export interface LyricPart {
  label: string;
  lines: string[];
}
/** Lyrics by part: a "## V1" line starts a part; text before the first heading is a part with no label. */
export function lyricParts(body: string): LyricPart[] {
  const parts: LyricPart[] = [];
  let cur: LyricPart = { label: '', lines: [] };
  for (const raw of body.split('\n')) {
    const h = /^##\s+(.+)$/.exec(raw.trim());
    if (h) {
      if (cur.label || cur.lines.length) parts.push(cur);
      cur = { label: h[1].trim(), lines: [] };
    } else if (raw.trim()) cur.lines.push(raw.trimEnd());
  }
  if (cur.label || cur.lines.length) parts.push(cur);
  return parts;
}

/** A lyric line as chord-over-text pieces: "[G]Bůh je [D]láska". */
export function segments(line: string): { chord: string; text: string }[] {
  const out: { chord: string; text: string }[] = [];
  const re = /\[([^\]]*)\]/g;
  let last = 0;
  let chord = '';
  let m: RegExpExecArray | null;
  while ((m = re.exec(line))) {
    const text = line.slice(last, m.index);
    if (text || chord) out.push({ chord, text });
    chord = m[1].trim();
    last = m.index + m[0].length;
  }
  const rest = line.slice(last);
  if (rest || chord || !out.length) out.push({ chord, text: rest });
  return out;
}

/** The parts in the song's order ("V1, REF, V2, REF"); labels with no part are skipped. No order: as written. */
export function songSequence(parts: LyricPart[], order: string | undefined): LyricPart[] {
  const labels = (order ?? '')
    .split(/[,;]/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (!labels.length) return parts;
  const byLabel = new Map(parts.map((p) => [p.label.toLowerCase(), p]));
  return labels.map((l) => byLabel.get(l.toLowerCase())).filter((p): p is LyricPart => !!p);
}

export const SETLIST_SONG_KEYS = ['song', 'key', 'singer', 'note'] as const;
export type SetlistSong = Partial<Record<(typeof SETLIST_SONG_KEYS)[number], string>> & { song: string };

export interface Setlist extends Base {
  date?: string;
  place?: string;
  band?: string;
  songs: SetlistSong[];
}
export const toSetlist = (e: IndexEntry): Setlist => ({
  ...base(e, 'Untitled setlist'),
  ...pick(e.fields, ['date', 'place', 'band'] as const),
  songs: objs(e.fields.songs)
    .map((o) => pick(o, SETLIST_SONG_KEYS))
    .filter((o): o is SetlistSong => !!o.song),
});

// ------------------------------------------------------------------ Sbor
export const PLAN_KEYS = ['step', 'minutes'] as const;
export type PlanStep = { step: string; minutes?: string };

export interface Lesson extends Base {
  date?: string;
  goal?: string;
  age?: string;
  verse?: string;
  idea?: string;
  materials?: string;
  plan: PlanStep[];
}
export const toLesson = (e: IndexEntry): Lesson => ({
  ...base(e, 'Untitled lesson'),
  ...pick(e.fields, ['date', 'goal', 'age', 'verse', 'idea', 'materials'] as const),
  plan: objs(e.fields.plan)
    .map((o) => pick(o, PLAN_KEYS))
    .filter((o): o is PlanStep => !!o.step),
});

/** "5" or "10-15" as [low, high]. */
export function minutesOf(m: string | undefined): [number, number] {
  const n = (m ?? '').match(/\d+/g)?.map(Number) ?? [];
  if (!n.length) return [0, 0];
  return [n[0], n[1] ?? n[0]];
}

export function planTotal(plan: PlanStep[]): string {
  if (!plan.length) return '';
  const lo = plan.reduce((a, s) => a + minutesOf(s.minutes)[0], 0);
  const hi = plan.reduce((a, s) => a + minutesOf(s.minutes)[1], 0);
  return lo === hi ? `${lo} min` : `${lo}–${hi} min`;
}

export const TEAM_KEYS = ['team', 'who', 'notes'] as const;
export type Team = Partial<Record<(typeof TEAM_KEYS)[number], string>> & { team: string };

export interface KdEvent extends Base {
  start?: string;
  end?: string;
  theme?: string;
  teams: Team[];
}
export const toKdEvent = (e: IndexEntry): KdEvent => ({
  ...base(e, 'Untitled KD event'),
  ...pick(e.fields, ['start', 'end', 'theme'] as const),
  teams: objs(e.fields.teams)
    .map((o) => pick(o, TEAM_KEYS))
    .filter((o): o is Team => !!o.team),
});

/** The earliest item dated today or later. */
export function nextDated<T extends { date?: string }>(items: T[], today: string): T | undefined {
  return items.filter((x) => !!x.date && x.date >= today).sort((a, b) => String(a.date).localeCompare(String(b.date)))[0];
}

/** Newest first by date, undated last, then by name. */
export const byDateDesc = <T extends { date?: string; name: string }>(a: T, b: T): number =>
  (b.date ?? '').localeCompare(a.date ?? '') || a.name.localeCompare(b.name, 'cs');

/** "20 Dec" from a YYYY-MM-DD key. */
export function shortDate(key: string | undefined): string {
  if (!key || !/^\d{4}-\d{2}-\d{2}/.test(key)) return '';
  return parseKey(key.slice(0, 10)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}
