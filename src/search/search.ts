// Phase 3 search (draft docs/mockups/search.png): one search over notes, tasks, projects, goals,
// collection items and calendar events, run on the device over what Kompas already holds.
// Accents and capitals are ignored and every word must be found; results come grouped by kind.
import type { Href } from 'expo-router';
import type { CalEvent } from '../calendar/event';
import { HUB_OF, LAYOUTS } from '../collections/itemLayouts';
import type { IndexEntry } from '../data/fileIndex';
import { healthSection } from '../fitness/healthSections';
import { extractTitle } from '../model/note';
import { fold } from '../notes/noteSearch';

export type SearchKind = 'note' | 'task' | 'project' | 'goal' | 'item' | 'event';

export interface SearchDoc {
  key: string;
  kind: SearchKind;
  title: string;
  /** Everything else that is searched (the body, an item's author and labels, an event's place). */
  text: string;
  /** A short "where": a Health section, a task's due day, "Recipe", an event's day and time. */
  where: string;
  href: Href;
  done?: boolean;
}

export interface SearchHit extends SearchDoc {
  /** The text around the first word found outside the title ('' when only the title matched). */
  snippet: string;
  score: number;
}

export interface SearchGroup {
  kind: SearchKind;
  label: string;
  hits: SearchHit[];
  /** How many more matched than are shown. */
  more: number;
}

const LABELS: Record<SearchKind, string> = {
  note: 'Notes',
  task: 'Tasks',
  project: 'Projects',
  goal: 'Goals',
  item: 'Collections',
  event: 'Events',
};
const ORDER: SearchKind[] = ['note', 'task', 'project', 'goal', 'item', 'event'];

const s = (v: unknown) => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '');
const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);

/** Body lines after the first, without markdown marks, in one line. */
const restOf = (body: string) =>
  body
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(1)
    .map((l) => l.replace(/^(#+|[-*+]|\d+\.|>)\s+/, '').replace(/\*\*|__|==/g, ''))
    .join(' ');

const plain = (body: string) =>
  body
    .split(/\r?\n/)
    .map((l) =>
      l
        .trim()
        .replace(/^(#+|[-*+]|\d+\.|>)\s+/, '')
        .replace(/\*\*|__|==/g, ''),
    )
    .filter(Boolean)
    .join(' ');

const SKIP_FIELDS = new Set(['id', 'type', 'created', 'updated', 'cover', 'name', 'title', 'status']);

/** A collection item's other words: author, labels, place… (string and list fields). */
function fieldWords(fields: Record<string, unknown>): string {
  const out: string[] = [];
  for (const [k, v] of Object.entries(fields)) {
    if (SKIP_FIELDS.has(k)) continue;
    if (Array.isArray(v)) out.push(...v.map(s).filter(Boolean));
    else if (typeof v === 'string' && !/^https?:\/\//.test(v)) out.push(v);
  }
  return out.join(' ');
}

const DAY = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
/** '' for a date that is not one (a file changed by hand): Intl throws on it. */
const dayLabel = (key: string) => {
  const d = new Date(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1, Number(key.slice(8, 10)));
  return /^\d{4}-\d{2}-\d{2}/.test(key) && !Number.isNaN(d.getTime()) ? DAY.format(d) : '';
};

/** Notes, tasks, projects, goals and collection items from the file index. */
export function docsFromIndex(entries: IndexEntry[]): SearchDoc[] {
  const out: SearchDoc[] = [];
  for (const e of entries) {
    const id = s(e.fields.id);
    if (e.folder === 'notes') {
      if (e.fields.archived === true) continue;
      const section = healthSection(s(e.fields.section) || undefined);
      out.push({
        key: `note:${e.localId}`,
        kind: 'note',
        title: extractTitle(e.body) || 'Untitled',
        text: restOf(e.body),
        where: section?.label ?? '',
        href: `/note/${e.localId}` as Href,
      });
    } else if (e.folder === 'tasks' && id) {
      const due = s(e.fields.due);
      out.push({
        key: `task:${id}`,
        kind: 'task',
        title: s(e.fields.title) || 'Untitled task',
        text: plain(e.body),
        where: due ? dayLabel(due) : '',
        href: `/task/${id}` as Href,
        done: e.fields.status === 'done',
      });
    } else if ((e.folder === 'projects' || e.folder === 'goals') && id) {
      const kind = e.folder === 'projects' ? 'project' : 'goal';
      out.push({
        key: `${kind}:${id}`,
        kind,
        title: s(e.fields.name) || s(e.fields.title) || 'Untitled',
        text: [plain(e.body), s(e.fields.why), s(e.fields.measure)].filter(Boolean).join(' '),
        where: kind === 'goal' && s(e.fields.year) ? s(e.fields.year) : '',
        href: `/${kind}/${id}` as Href,
        done: e.fields.status === 'done' || e.fields.status === 'dropped',
      });
    } else if (HUB_OF[e.folder] && LAYOUTS[e.folder]) {
      const itemId = id || e.localId;
      out.push({
        key: `item:${itemId}`,
        kind: 'item',
        title: s(e.fields.name) || extractTitle(e.body) || 'Untitled',
        text: [fieldWords(e.fields), plain(e.body)].filter(Boolean).join(' '),
        where: cap(LAYOUTS[e.folder].what),
        href: `/item/${itemId}` as Href,
      });
    }
  }
  return out;
}

/** Calendar events (each once). */
export function docsFromEvents(events: CalEvent[]): SearchDoc[] {
  const seen = new Set<string>();
  const out: SearchDoc[] = [];
  for (const e of events) {
    const key = `event:${e.calendarId}/${e.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const day = e.start.slice(0, 10);
    out.push({
      key,
      kind: 'event',
      title: e.title || 'Untitled event',
      text: [e.location, e.description].filter(Boolean).join(' '),
      where: [dayLabel(day), e.allDay ? '' : e.start.slice(11, 16)].filter(Boolean).join(', '),
      href: `/event/${encodeURIComponent(e.calendarId)}/${encodeURIComponent(e.id)}` as Href,
    });
  }
  return out;
}

const BEFORE = 30;
const AFTER = 60;

// Folding is the slow part, and the text does not change between letters: once for each doc.
const foldedDocs = new WeakMap<SearchDoc, { title: string; all: string }>();
function foldedOf(d: SearchDoc) {
  let f = foldedDocs.get(d);
  if (!f) {
    const title = fold(d.title);
    f = { title, all: `${title} ${fold(d.text)} ${fold(d.where)}` };
    foldedDocs.set(d, f);
  }
  return f;
}

function snippetOf(text: string, ws: string[]): string {
  const f = fold(text);
  const at = ws.map((w) => f.indexOf(w)).filter((i) => i >= 0);
  if (!at.length) return '';
  const hit = Math.min(...at);
  const from = Math.max(0, hit - BEFORE);
  const to = Math.min(text.length, hit + AFTER);
  return `${from > 0 ? '…' : ''}${text.slice(from, to).trim()}${to < text.length ? '…' : ''}`;
}

/** The query's hits, grouped by kind; groups ordered by their best hit. Empty for an empty query. */
export function searchAll(docs: SearchDoc[], query: string, perGroup = 5): SearchGroup[] {
  const ws = fold(query).split(/\s+/).filter(Boolean);
  if (!ws.length) return [];
  const byKind = new Map<SearchKind, { doc: SearchDoc; score: number }[]>();
  for (const d of docs) {
    const { title, all } = foldedOf(d);
    if (!ws.every((w) => all.includes(w))) continue;
    let score = ws.every((w) => title.includes(w)) ? 3 : ws.some((w) => title.includes(w)) ? 2 : 1;
    if (title.startsWith(ws[0])) score += 1;
    if (d.done) score -= 2;
    const found = byKind.get(d.kind);
    if (found) found.push({ doc: d, score });
    else byKind.set(d.kind, [{ doc: d, score }]);
  }
  const groups: (SearchGroup & { best: number })[] = [];
  for (const kind of ORDER) {
    const hits = byKind.get(kind);
    if (!hits) continue;
    hits.sort((a, b) => b.score - a.score || a.doc.title.localeCompare(b.doc.title));
    groups.push({
      kind,
      label: LABELS[kind],
      hits: hits.slice(0, perGroup).map(({ doc, score }) => {
        const { title } = foldedOf(doc);
        return { ...doc, score, snippet: ws.every((w) => title.includes(w)) ? '' : snippetOf(doc.text, ws) };
      }),
      more: Math.max(0, hits.length - perGroup),
      best: hits[0].score,
    });
  }
  groups.sort((a, b) => b.best - a.best || ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
  return groups.map(({ best: _best, ...g }) => g);
}
