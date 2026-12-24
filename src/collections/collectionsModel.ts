// Stage 7, Collections (spec 8.17, inventory 2026-12-08-collections-inventory.md): Books, Food,
// Entertainment, Travel, Tools and Interesting. One file per record under its folder, flat fields
// (lists are YAML lists); the owner's Czech values are kept (chci číst, Snadné, viděno, příroda…).
import type { IndexEntry } from '../data/fileIndex';
import { fold } from '../notes/noteSearch';

export const COLLECTION_FOLDERS = {
  books: 'books',
  recipes: 'food/recipes',
  tips: 'food/tips',
  entertainment: 'entertainment',
  places: 'travel/places',
  tools: 'tools',
  interesting: 'interesting',
} as const;
export type CollectionFolder = (typeof COLLECTION_FOLDERS)[keyof typeof COLLECTION_FOLDERS];

// ------------------------------------------------------------------ readers
export const str = (v: unknown): string | undefined =>
  typeof v === 'number' ? String(v) : typeof v === 'string' && v.trim() ? v.trim() : undefined;
export const strs = (v: unknown): string[] =>
  Array.isArray(v)
    ? v.map((x) => (typeof x === 'number' ? String(x) : x)).filter((x): x is string => typeof x === 'string' && x.trim() !== '')
    : [];
const objs = (v: unknown): Record<string, unknown>[] =>
  Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)) : [];
const dateOf = (v: unknown): string | undefined => {
  const s = str(v);
  return s && /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : undefined;
};

export interface Base {
  id: string;
  name: string;
  body: string;
  cover?: string;
  /** When the record was made (its id is time-ordered; `created` wins when set). */
  created: string;
}
const base = (e: IndexEntry, fallback: string): Base => ({
  id: String(e.fields.id ?? e.localId),
  name: str(e.fields.name) ?? fallback,
  body: e.body,
  cover: coverUrl(e.fields.cover),
  created: dateOf(e.fields.created) ?? '',
});

/** A cover only when it is a web address (https://…). */
export function coverUrl(v: unknown): string | undefined {
  const s = str(v);
  return s && /^https:\/\/\S+$/i.test(s) ? s : undefined;
}

/** Inventory 0: a rating is a whole number 0–5; accepts 4, "4/5" or "★★★★". */
export function ratingOf(v: unknown): number {
  if (typeof v === 'number') return Math.max(0, Math.min(5, Math.round(v)));
  const s = str(v) ?? '';
  const stars = (s.match(/★/g) ?? []).length;
  if (stars) return Math.min(5, stars);
  const n = parseInt(s, 10);
  return Number.isFinite(n) ? Math.max(0, Math.min(5, n)) : 0;
}

/** Inventory 0: "30", "30 min", "1 h 30 min", "1,5 h", "2 hod" → minutes (0 when unknown). */
export function minutesOf(v: unknown): number {
  const s = (str(v) ?? '').toLowerCase().replace(',', '.');
  if (!s) return 0;
  const h = s.match(/(\d+(?:\.\d+)?)\s*(h|hod)/);
  const m = s.match(/(\d+)\s*m/);
  if (h || m) return Math.round((h ? parseFloat(h[1]) * 60 : 0) + (m ? parseInt(m[1], 10) : 0));
  const n = parseFloat(s);
  return Number.isFinite(n) ? Math.round(n) : 0;
}

/** 25 → "25 min", 180 → "3 h", 95 → "1 h 35 min". */
export const timeText = (min: number) =>
  min < 60 ? `${min} min` : [`${Math.floor(min / 60)} h`, min % 60 ? `${min % 60} min` : ''].filter(Boolean).join(' ');

/** Inventory 0: "49.0281, 13.7766" or [lat, lon] → {lat, lon} when valid. */
export function gpsOf(v: unknown): { lat: number; lon: number } | undefined {
  const parts = Array.isArray(v)
    ? v.map(Number)
    : (str(v) ?? '')
        .split(/[,;\s]+/)
        .filter(Boolean)
        .map(Number);
  if (parts.length !== 2 || parts.some((n) => !Number.isFinite(n))) return undefined;
  const [lat, lon] = parts;
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : undefined;
}

export const mapyCz = (g: { lat: number; lon: number }) =>
  `https://mapy.cz/turisticka?source=coor&id=${g.lon}%2C${g.lat}&x=${g.lon}&y=${g.lat}&z=15`;

/** Inventory 0: covers without a picture get one of 8 gradients, chosen from the title. */
export const GRADIENTS: [string, string][] = [
  ['#3a7bd5', '#00d2ff'],
  ['#2f9e57', '#9be15d'],
  ['#f7971e', '#ffd200'],
  ['#e53935', '#ff8a65'],
  ['#7b2ff7', '#c471f5'],
  ['#0f9b8e', '#5ee7df'],
  ['#b79a6a', '#e8d5b0'],
  ['#636e72', '#b2bec3'],
];
export function gradientOf(title: string): [string, string] {
  let h = 0;
  for (const ch of title) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return GRADIENTS[Math.abs(h) % GRADIENTS.length];
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "12 Nov". */
export const shortDate = (key?: string) =>
  key && /^\d{4}-\d{2}-\d{2}/.test(key) ? `${Number(key.slice(8, 10))} ${MONTHS[Number(key.slice(5, 7)) - 1]}` : '';

/** Whole days from `a` to `b` (keys). */
export function daysBetween(a: string, b: string): number {
  const t = (k: string) => Date.UTC(Number(k.slice(0, 4)), Number(k.slice(5, 7)) - 1, Number(k.slice(8, 10)));
  return Math.round((t(b) - t(a)) / 86_400_000);
}

export const byName = <T extends { name: string }>(a: T, b: T) => a.name.localeCompare(b.name, 'cs');
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const average = (xs: number[]) =>
  xs.length
    ? (xs.reduce((a, b) => a + b, 0) / xs.length).toLocaleString('cs-CZ', { maximumFractionDigits: 1, minimumFractionDigits: 1 })
    : '–';

// ------------------------------------------------------------------ Books
export const BOOK_STATUS = { want: 'chci číst', reading: 'čtu', read: 'přečteno' } as const;
export type BookState = keyof typeof BOOK_STATUS;
export interface Chapter {
  name?: string;
  summary?: string;
  notes?: string;
}
export interface PracticeItem {
  text: string;
  done: boolean;
}
export interface Book extends Base {
  author?: string;
  year?: string;
  state: BookState;
  rating: number;
  started?: string;
  finished?: string;
  idea?: string;
  chapters: Chapter[];
  keyIdeas: string[];
  quotes: string[];
  practice: PracticeItem[];
}
/** Inventory 5.3: read if přečteno or a finished date; reading if čtu or a started date. */
export function bookState(f: Record<string, unknown>): BookState {
  const s = fold(str(f.status) ?? '');
  if (/precte|docte|read|hotov/.test(s) || dateOf(f.finished)) return 'read';
  if (/ctu|rozect|reading/.test(s) || dateOf(f.started)) return 'reading';
  return 'want';
}
export const practiceOf = (v: unknown): PracticeItem[] =>
  objs(v)
    .map((o) => ({ text: str(o.text) ?? '', done: o.done === true }))
    .filter((p) => p.text);
export const toBook = (e: IndexEntry): Book => ({
  ...base(e, 'Untitled book'),
  author: str(e.fields.author),
  year: str(e.fields.year),
  state: bookState(e.fields),
  rating: ratingOf(e.fields.rating),
  started: dateOf(e.fields.started),
  finished: dateOf(e.fields.finished),
  idea: str(e.fields.idea),
  chapters: objs(e.fields.chapters).map((o) => ({ name: str(o.name), summary: str(o.summary), notes: str(o.notes) })),
  keyIdeas: strs(e.fields.keyIdeas),
  quotes: strs(e.fields.quotes),
  practice: practiceOf(e.fields.practice),
});
/** Choosing a status (5.4): Reading fills Started; Read fills Finished (and Started); leaving Read clears Finished. */
export function withBookState(f: Record<string, unknown>, state: BookState, today: string): Record<string, unknown> {
  const next: Record<string, unknown> = { ...f, status: BOOK_STATUS[state] };
  if (state !== 'want' && !dateOf(f.started)) next.started = today;
  if (state === 'read') next.finished = dateOf(f.finished) ?? today;
  else delete next.finished;
  if (state === 'want') delete next.started;
  return next;
}

// ------------------------------------------------------------------ Food
export const FOOD_CATEGORIES = ['breakfast', 'lunch', 'dinner', 'dessert', 'sauce', 'traditional', 'Kristina'] as const;
export const DIFFICULTIES = ['Snadné', 'Střední', 'Náročné'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];
export const DIFFICULTY_COLOR: Record<Difficulty, string> = { Snadné: '#34c759', Střední: '#ff9500', Náročné: '#ff3b30' };
/** Inventory 1.3: Snadné / Střední / Náročné, also 1–3 and easy/medium/hard words. */
export function difficultyOf(v: unknown): Difficulty | undefined {
  const s = fold(str(v) ?? '');
  if (!s) return undefined;
  if (/^1$|snad|easy|lehk/.test(s)) return 'Snadné';
  if (/^2$|str|med/.test(s)) return 'Střední';
  if (/^3$|naroc|tez|hard/.test(s)) return 'Náročné';
  return undefined;
}
export interface Recipe extends Base {
  minutes: number;
  time?: string;
  difficulty?: Difficulty;
  servings?: string;
  link?: string;
  categories: string[];
  ingredients: string[];
  steps: string[];
}
export const toRecipe = (e: IndexEntry): Recipe => ({
  ...base(e, 'Untitled recipe'),
  minutes: minutesOf(e.fields.time),
  time: str(e.fields.time),
  difficulty: difficultyOf(e.fields.difficulty),
  servings: str(e.fields.servings),
  link: str(e.fields.link),
  categories: strs(e.fields.categories),
  ingredients: strs(e.fields.ingredients),
  steps: strs(e.fields.steps),
});
/** Categories in the canonical order, unknown ones after. */
export function sortCategories(cats: string[], canon: readonly string[] = FOOD_CATEGORIES): string[] {
  const order = (c: string) => {
    const i = canon.indexOf(c);
    return i < 0 ? 99 : i;
  };
  return [...new Set(cats)].sort((a, b) => order(a) - order(b) || a.localeCompare(b, 'cs'));
}
/** The owner's Czech values stay in the files; the screens show them in English. Unknown values show as they are. */
const SHOWN: Record<string, string> = {
  Snadné: 'Easy',
  Střední: 'Medium',
  Náročné: 'Hard',
  'chci číst': 'Want to read',
  čtu: 'Reading',
  přečteno: 'Read',
  'chci vidět': 'Want to watch',
  sleduji: 'Watching',
  viděno: 'Watched',
  'chci poslechnout': 'Want to listen',
  poslechnuto: 'Listened',
  seriál: 'Series',
  příroda: 'Nature',
  výhled: 'Viewpoint',
  jídlo: 'Food',
  ubytování: 'Stay',
  památka: 'Landmark',
  muzeum: 'Museum',
  'pro děti': 'For kids',
};
export const valueLabel = (v: string): string => SHOWN[v] ?? v;
export const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export type Tip = Base;
export const toTip = (e: IndexEntry): Tip => base(e, 'Untitled tip');
/** The meta line under a recipe: "25 min, Easy, 4 servings". */
export function recipeLine(r: Recipe): string {
  const n = Number(r.servings);
  const servings = r.servings ? `${r.servings} ${n === 1 ? 'serving' : 'servings'}` : '';
  const parts = [r.minutes ? `${r.minutes} min` : '', r.difficulty ? valueLabel(r.difficulty) : '', servings].filter(Boolean);
  return parts.length ? parts.join(', ') : 'Add time and difficulty';
}

// ------------------------------------------------------------------ Entertainment
export type EntKind = 'film' | 'series' | 'album';
export type EntState = 'want' | 'watching' | 'done';
export const ENT_TYPE: Record<EntKind, string> = { film: 'film', series: 'seriál', album: 'album' };
export const ENT_LABEL: Record<EntKind, string> = { film: 'Film', series: 'Series', album: 'Album' };
/** The Czech status word written for each kind and state (inventory 3.3). */
export function entStatus(kind: EntKind, state: EntState): string {
  if (kind === 'album') return state === 'done' ? 'poslechnuto' : 'chci poslechnout';
  if (state === 'done') return 'viděno';
  return state === 'watching' && kind === 'series' ? 'sleduji' : 'chci vidět';
}
export interface EntItem extends Base {
  kind: EntKind;
  state: EntState;
  artist?: string;
  year?: string;
  genres: string[];
  rating: number;
  tracks: string[];
}
export function entKind(f: Record<string, unknown>): EntKind {
  const t = fold(str(f.kind) ?? '');
  if (/album|hudb|music|song|pisen|single/.test(t) || str(f.artist)) return 'album';
  if (/serial|series|show/.test(t)) return 'series';
  return 'film';
}
export function entState(f: Record<string, unknown>): EntState {
  const s = fold(str(f.status) ?? '');
  if (/viden|zhlednut|watched|slysen|poslechnut|listened|hotov|dokouk/.test(s)) return 'done';
  if (/sleduj|koukam|watching|poslouch/.test(s)) return 'watching';
  return 'want';
}
export const genresOf = (v: unknown): string[] =>
  (str(v) ?? '')
    .split(',')
    .map((g) => g.trim().toLowerCase())
    .filter(Boolean);
export const toEnt = (e: IndexEntry): EntItem => ({
  ...base(e, 'Untitled'),
  kind: entKind(e.fields),
  state: entState(e.fields),
  artist: str(e.fields.artist),
  year: str(e.fields.year),
  genres: genresOf(e.fields.genre),
  rating: ratingOf(e.fields.rating),
  tracks: strs(e.fields.tracks),
});
/** Switching type keeps what the status means. */
export function withEntKind(f: Record<string, unknown>, kind: EntKind): Record<string, unknown> {
  const state = entState(f);
  const s = kind !== 'series' && state === 'watching' ? 'want' : state;
  return { ...f, kind: ENT_TYPE[kind], status: entStatus(kind, s) };
}
/** "Series, 2022, drama" (+ artist for albums). */
export function entLine(x: EntItem): string {
  return [ENT_LABEL[x.kind], x.artist, x.year, x.genres[0]].filter(Boolean).join(', ');
}
/** The most common genres, most first. */
export function genreCounts(items: EntItem[], max = 6): { genre: string; n: number }[] {
  const m = new Map<string, number>();
  for (const x of items) for (const g of x.genres) m.set(g, (m.get(g) ?? 0) + 1);
  return [...m.entries()]
    .map(([genre, n]) => ({ genre, n }))
    .sort((a, b) => b.n - a.n || a.genre.localeCompare(b.genre, 'cs'))
    .slice(0, max);
}

// ------------------------------------------------------------------ Travel
export const PLACE_TYPES = ['příroda', 'výhled', 'jídlo', 'ubytování', 'památka', 'muzeum', 'pro děti'] as const;
export interface Place extends Base {
  region?: string;
  type?: string;
  visited: boolean;
  visitedOn?: string;
  rating: number;
  gps?: { lat: number; lon: number };
  gpsText?: string;
  link?: string;
  note?: string;
  why: string[];
}
const truthy = (v: unknown) => v === true || /^(true|ano|yes|✓|x)$/i.test(str(v) ?? '');
export const toPlace = (e: IndexEntry): Place => ({
  ...base(e, 'Untitled place'),
  region: str(e.fields.region)?.toUpperCase(),
  type: str(e.fields.kind),
  visited: !!dateOf(e.fields.visited) || truthy(e.fields.visited),
  visitedOn: dateOf(e.fields.visited),
  rating: ratingOf(e.fields.rating),
  gps: gpsOf(e.fields.gps),
  gpsText: str(e.fields.gps),
  link: str(e.fields.link),
  note: str(e.fields.note),
  why: strs(e.fields.why),
});
/** "ŠUMAVA" → "Šumava", "ČESKÉ ŠVÝCARSKO" → "České švýcarsko". */
export const regionName = (r: string) => capital(r.toLocaleLowerCase('cs'));
export function sortTypes(types: string[]): string[] {
  const order = (c: string) => {
    const i = (PLACE_TYPES as readonly string[]).indexOf(c);
    return i < 0 ? 99 : i;
  };
  return [...new Set(types)].sort((a, b) => order(a) - order(b) || a.localeCompare(b, 'cs'));
}
export interface Region {
  name: string;
  places: number;
  visited: number;
}
export function regionsOf(places: Place[]): Region[] {
  const m = new Map<string, Region>();
  for (const p of places) {
    if (!p.region) continue;
    const r = m.get(p.region) ?? { name: p.region, places: 0, visited: 0 };
    r.places++;
    if (p.visited) r.visited++;
    m.set(p.region, r);
  }
  return [...m.values()].sort((a, b) => a.name.localeCompare(b.name, 'cs'));
}

// ------------------------------------------------------------------ Tools
export const TOOL_CATEGORIES = [
  'Claude skills',
  'AI',
  'Design – resources',
  'Design – apps',
  'Development',
  'Productivity',
  'Websites',
] as const;
export const CATEGORY_EMOJI: Record<string, string> = {
  'Claude skills': '✳️',
  AI: '🤖',
  'Design – resources': '🎨',
  'Design – apps': '🖌️',
  Development: '💻',
  Productivity: '⚡',
  Websites: '🌐',
};
export interface Tool extends Base {
  category?: string;
  what?: string;
  url?: string;
  host?: string;
  command?: string;
  pinned: boolean;
}
const TRACKING = /^(utm_.*|fbclid|gclid|mc_.*|mcp_token|igsh|ref|si)$/i;
/** Inventory 6.3: tracking parameters are taken off a tool's address. */
export function cleanUrl(u?: string): string | undefined {
  if (!u) return undefined;
  try {
    const url = new URL(u);
    for (const k of [...url.searchParams.keys()]) if (TRACKING.test(k)) url.searchParams.delete(k);
    return url.toString();
  } catch {
    return undefined;
  }
}
export const hostOf = (u?: string) => {
  try {
    return u ? new URL(u).host.replace(/^www\./, '') : undefined;
  } catch {
    return undefined;
  }
};
/** A tool without a category that mentions Claude and a skill, plugin or MCP is a Claude skill (6.3). */
export function toolCategory(f: Record<string, unknown>, name: string): string | undefined {
  const c = str(f.category);
  if (c) return c;
  const text = fold(`${name} ${str(f.what) ?? ''}`);
  return /claude/.test(text) && /skill|plugin|mcp/.test(text) ? 'Claude skills' : undefined;
}
export const toTool = (e: IndexEntry): Tool => {
  const b = base(e, 'Untitled tool');
  const url = cleanUrl(str(e.fields.url));
  return {
    ...b,
    category: toolCategory(e.fields, b.name),
    what: str(e.fields.what),
    url,
    host: hostOf(url),
    command: str(e.fields.command),
    pinned: truthy(e.fields.pinned),
  };
};
export function toolMatches(t: Tool, q: string): boolean {
  const f = fold(q.trim());
  return !f || fold([t.name, t.what, t.category, t.host, t.command].filter(Boolean).join(' ')).includes(f);
}
/** Categories in the fixed order, then others by name. */
export function sortToolCategories(cats: string[]): string[] {
  const order = (c: string) => {
    const i = (TOOL_CATEGORIES as readonly string[]).indexOf(c);
    return i < 0 ? 99 : i;
  };
  return [...new Set(cats)].sort((a, b) => order(a) - order(b) || a.localeCompare(b, 'cs'));
}

// ------------------------------------------------------------------ Interesting
export interface InterestingNote extends Base {
  group?: string;
  tags: string[];
  link?: string;
}
export const tagsOf = (v: unknown): string[] =>
  (Array.isArray(v) ? strs(v) : (str(v) ?? '').split(/[,\s]+/)).map((t) => t.replace(/^#/, '').trim().toLowerCase()).filter(Boolean);
export const toInteresting = (e: IndexEntry): InterestingNote => ({
  ...base(e, 'Untitled note'),
  group: str(e.fields.group),
  // `tags` is the note format's own field (record updates cannot write it), so Kompas writes `labels`.
  tags: tagsOf(e.fields.labels ?? e.fields.tags),
  link: str(e.fields.link),
});
export function noteMatches(n: InterestingNote, q: string): boolean {
  const f = fold(q.trim().replace(/^#/, ''));
  return !f || fold([n.name, n.group, n.tags.join(' '), n.body].filter(Boolean).join(' ')).includes(f);
}
