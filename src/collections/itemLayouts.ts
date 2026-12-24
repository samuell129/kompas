// What each collection's item page shows (inventory 1.4, 2.4, 3.4, 5.4, 6.3, 8): the cover beside the name, what is
// known about it as lines, and the sections below. ItemScreen draws any of them.
import type { RecordFields } from '../records/records';
import {
  COLLECTION_FOLDERS,
  DIFFICULTIES,
  ENT_LABEL,
  PLACE_TYPES,
  TOOL_CATEGORIES,
  bookState,
  capital,
  daysBetween,
  difficultyOf,
  entKind,
  entState,
  entStatus,
  genresOf,
  gpsOf,
  mapyCz,
  minutesOf,
  regionName,
  shortDate,
  str,
  strs,
  timeText,
  valueLabel,
  withBookState,
  withEntKind,
  type BookState,
  type EntKind,
  type EntState,
} from './collectionsModel';

type F = RecordFields;
export type Option = { value: string; label: string };
export type Control =
  | { kind: 'segment'; label: string; options: (f: F) => Option[]; value: (f: F) => string; pick: (f: F, v: string, today: string) => F }
  | {
      kind: 'chips';
      key: string;
      label: string;
      /** A fixed list, or 'food' for the owner's recipe categories (settings). */
      options: readonly string[] | 'food';
      multi?: boolean;
    }
  | { kind: 'stars'; key: string; label: string }
  | {
      kind: 'field';
      key: string;
      label: string;
      placeholder?: string;
      show?: (f: F) => boolean;
      /** A button beside the field (Open ↗, Mapy.cz ↗) when the value allows one. */
      action?: (value: string) => { label: string; url: string } | undefined;
    }
  | { kind: 'toggle'; key: string; label: string };
export type Section =
  | {
      kind: 'lines';
      key: string;
      label: string;
      placeholder: string;
      numbered?: boolean;
      /** Offers its lines to the To buy list. */ buy?: boolean;
      show?: (f: F) => boolean;
    }
  | { kind: 'text'; key: string; label: string; placeholder: string }
  | { kind: 'body'; label: string; placeholder: (f: F) => string }
  | { kind: 'checklist'; key: string; label: string }
  | { kind: 'chapters'; key: string };
export interface Layout {
  what: string;
  /** The line under the name ("25 min, easy, breakfast"). */
  facts: (f: F, today: string) => string;
  /** Read first, changed after Edit (a recipe while cooking). */
  read?: boolean;
  /** A field that stands under the name as text. */
  lead?: { key: string; label: string; placeholder: string };
  nameLabel: string;
  cover?: { ratio: number; sub: (f: F) => string | undefined };
  head: Control[];
  sections: Section[];
}

const https = (v: string) => (/^https:\/\/\S+$/i.test(v.trim()) ? { label: 'Open ↗', url: v.trim() } : undefined);
const joined = (parts: (string | undefined | false)[]) => parts.filter(Boolean).join(', ');
const coverField: Control = { kind: 'field', key: 'cover', label: 'Cover', placeholder: 'https://… (a picture on the web)' };

const book: Layout = {
  what: 'book',
  facts: (f, today) => {
    const s = str(f.started);
    const e = str(f.finished);
    const days =
      s && e
        ? `read in ${Math.max(1, daysBetween(s, e))} days`
        : s && bookState(f) === 'reading'
          ? `reading for ${Math.max(0, daysBetween(s, today))} days`
          : '';
    return joined([str(f.author), str(f.year), days]) || 'Book';
  },
  nameLabel: 'Title',
  cover: { ratio: 2 / 3, sub: (f) => str(f.author) },
  head: [
    {
      kind: 'segment',
      label: 'Status',
      options: () => [
        { value: 'want', label: 'Want to read' },
        { value: 'reading', label: 'Reading' },
        { value: 'read', label: 'Read' },
      ],
      value: (f) => bookState(f),
      pick: (f, v, today) => withBookState(f, v as BookState, today),
    },
    { kind: 'stars', key: 'rating', label: 'Rating' },
    { kind: 'field', key: 'author', label: 'Author' },
    { kind: 'field', key: 'year', label: 'Year' },
    { kind: 'field', key: 'started', label: 'Started', placeholder: 'YYYY-MM-DD' },
    { kind: 'field', key: 'finished', label: 'Finished', placeholder: 'YYYY-MM-DD' },
    coverField,
  ],
  sections: [
    { kind: 'text', key: 'idea', label: 'Main idea', placeholder: 'The whole book in one sentence' },
    { kind: 'chapters', key: 'chapters' },
    { kind: 'lines', key: 'keyIdeas', label: 'Key ideas', placeholder: 'One idea per line' },
    { kind: 'lines', key: 'quotes', label: 'Quotes', placeholder: 'One quote per line' },
    { kind: 'checklist', key: 'practice', label: 'To put into practice' },
  ],
};

const recipe: Layout = {
  what: 'recipe',
  facts: (f) => {
    const n = str(f.servings);
    const hard = difficultyOf(f.difficulty);
    return (
      joined([
        minutesOf(f.time) ? timeText(minutesOf(f.time)) : '',
        n && `${n} ${n === '1' ? 'serving' : 'servings'}`,
        hard && valueLabel(hard).toLowerCase(),
        ...strs(f.categories),
      ]) || 'Recipe'
    );
  },
  read: true,
  nameLabel: 'Name',
  cover: { ratio: 4 / 3, sub: (f) => (minutesOf(f.time) ? `${minutesOf(f.time)} min` : undefined) },
  head: [
    { kind: 'chips', key: 'categories', label: 'Categories', options: 'food', multi: true },
    {
      kind: 'segment',
      label: 'Difficulty',
      options: () => DIFFICULTIES.map((d) => ({ value: d, label: valueLabel(d) })),
      value: (f) => difficultyOf(f.difficulty) ?? '',
      pick: (f, v) => ({ ...f, difficulty: difficultyOf(f.difficulty) === v ? undefined : v }),
    },
    { kind: 'field', key: 'time', label: 'Time', placeholder: 'e.g. 45 min' },
    { kind: 'field', key: 'servings', label: 'Servings' },
    { kind: 'field', key: 'link', label: 'Original recipe', placeholder: 'https://…', action: https },
    { ...coverField, label: 'Photo' },
  ],
  sections: [
    { kind: 'lines', key: 'ingredients', label: 'Ingredients', placeholder: 'One ingredient per line, e.g. 500 g mouky', buy: true },
    { kind: 'lines', key: 'steps', label: 'Steps', placeholder: 'One step per line; they are numbered for you', numbered: true },
    { kind: 'body', label: 'Notes', placeholder: () => 'Notes' },
  ],
};

const tip: Layout = {
  what: 'tip',
  facts: () => 'Tip',
  nameLabel: 'Tip',
  head: [],
  sections: [{ kind: 'body', label: 'How it works', placeholder: () => 'How it works' }],
};

const entOptions = (kind: EntKind): Option[] =>
  kind === 'album'
    ? [
        { value: 'want', label: 'Want to listen' },
        { value: 'done', label: 'Listened' },
      ]
    : [
        { value: 'want', label: 'Want to watch' },
        ...(kind === 'series' ? [{ value: 'watching', label: 'Watching' }] : []),
        { value: 'done', label: 'Watched' },
      ];
const entertainment: Layout = {
  what: 'item',
  facts: (f) => joined([ENT_LABEL[entKind(f)], str(f.artist), str(f.year), genresOf(f.genre).join(', ')]),
  nameLabel: 'Title',
  cover: { ratio: 2 / 3, sub: (f) => str(f.artist) ?? str(f.year) },
  head: [
    {
      kind: 'segment',
      label: 'Type',
      options: () => (Object.keys(ENT_LABEL) as EntKind[]).map((k) => ({ value: k, label: ENT_LABEL[k] })),
      value: (f) => entKind(f),
      pick: (f, v) => withEntKind(f, v as EntKind),
    },
    {
      kind: 'segment',
      label: 'Status',
      options: (f) => entOptions(entKind(f)),
      value: (f) => entState(f),
      pick: (f, v) => ({ ...f, status: entStatus(entKind(f), v as EntState) }),
    },
    { kind: 'stars', key: 'rating', label: 'Rating' },
    { kind: 'field', key: 'artist', label: 'Artist', show: (f) => entKind(f) === 'album' },
    { kind: 'field', key: 'year', label: 'Year' },
    { kind: 'field', key: 'genre', label: 'Genre', placeholder: 'drama, komedie…' },
    coverField,
  ],
  sections: [
    { kind: 'lines', key: 'tracks', label: 'Favourite tracks', placeholder: 'One track per line', show: (f) => entKind(f) === 'album' },
    { kind: 'body', label: 'Impression', placeholder: (f) => (entKind(f) === 'album' ? 'How did it sound?' : 'What did you think?') },
  ],
};

const place: Layout = {
  what: 'place',
  facts: (f) => joined([str(f.region) && regionName(String(f.region)), str(f.kind) && valueLabel(str(f.kind)!).toLowerCase()]) || 'Place',
  nameLabel: 'Place',
  cover: { ratio: 4 / 3, sub: (f) => (str(f.region) ? regionName(String(f.region)) : undefined) },
  head: [
    { kind: 'chips', key: 'kind', label: 'Type', options: PLACE_TYPES },
    {
      kind: 'segment',
      label: 'Status',
      options: () => [
        { value: 'want', label: 'Want to go' },
        { value: 'visited', label: 'Visited' },
      ],
      value: (f) => (f.visited ? 'visited' : 'want'),
      pick: (f, v, today) => ({ ...f, visited: v === 'visited' ? (str(f.visited) ?? today) : undefined }),
    },
    { kind: 'stars', key: 'rating', label: 'Rating' },
    { kind: 'field', key: 'region', label: 'Region', placeholder: 'ŠUMAVA' },
    { kind: 'field', key: 'visited', label: 'Visited on', placeholder: 'YYYY-MM-DD' },
    {
      kind: 'field',
      key: 'gps',
      label: 'GPS',
      placeholder: '49.0281, 13.7766',
      action: (v) => (gpsOf(v) ? { label: 'Mapy.cz ↗', url: mapyCz(gpsOf(v)!) } : undefined),
    },
    { kind: 'field', key: 'link', label: 'Link', placeholder: 'https://…', action: https },
    { kind: 'field', key: 'note', label: 'Short note', placeholder: 'Parking, opening hours, best season' },
    { ...coverField, label: 'Photo' },
  ],
  sections: [
    { kind: 'lines', key: 'why', label: 'Why go', placeholder: 'One reason per line' },
    { kind: 'body', label: 'Notes from the trip', placeholder: (f) => (f.visited ? 'How was it?' : 'Write here after the trip') },
  ],
};

const tool: Layout = {
  what: 'tool',
  facts: (f) => str(f.category) ?? 'Tool',
  lead: { key: 'what', label: 'What it’s for', placeholder: 'What it’s for' },
  nameLabel: 'Name',
  head: [
    { kind: 'chips', key: 'category', label: 'Category', options: TOOL_CATEGORIES },
    { kind: 'field', key: 'url', label: 'Web address', placeholder: 'https://…', action: https },
    { kind: 'field', key: 'command', label: 'Install or run command', placeholder: '/plugin install …' },
    { kind: 'toggle', key: 'pinned', label: 'Pinned' },
  ],
  sections: [{ kind: 'body', label: 'How I use it', placeholder: () => 'How you use it, tips' }],
};

const interesting: Layout = {
  what: 'note',
  facts: (f) => joined([str(f.group) && capital(String(f.group)), shortDate(str(f.created))]) || 'Interesting',
  nameLabel: 'Title',
  head: [
    { kind: 'field', key: 'group', label: 'Group', placeholder: 'Science' },
    { kind: 'field', key: 'labels', label: 'Tags', placeholder: 'science, space' },
    { kind: 'field', key: 'link', label: 'Link', placeholder: 'https://…', action: https },
    coverField,
  ],
  sections: [{ kind: 'body', label: 'Note', placeholder: () => 'Write or paste here' }],
};

export const LAYOUTS: Record<string, Layout> = {
  [COLLECTION_FOLDERS.books]: book,
  [COLLECTION_FOLDERS.recipes]: recipe,
  [COLLECTION_FOLDERS.tips]: tip,
  [COLLECTION_FOLDERS.entertainment]: entertainment,
  [COLLECTION_FOLDERS.places]: place,
  [COLLECTION_FOLDERS.tools]: tool,
  [COLLECTION_FOLDERS.interesting]: interesting,
};

/** Where Back goes from an item when there is no history. */
/** Entertainment's own lists, which its page opens beside itself like an item. */
export const ENT_LISTS: readonly string[] = ['watch', 'listen', 'done', 'best'];

export const HUB_OF: Record<string, string> = {
  [COLLECTION_FOLDERS.books]: '/books',
  [COLLECTION_FOLDERS.recipes]: '/food',
  [COLLECTION_FOLDERS.tips]: '/food',
  [COLLECTION_FOLDERS.entertainment]: '/entertainment',
  [COLLECTION_FOLDERS.places]: '/travel',
  [COLLECTION_FOLDERS.tools]: '/tools',
  [COLLECTION_FOLDERS.interesting]: '/interesting',
};
