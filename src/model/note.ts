import { parse, stringify } from 'yaml';
import { monotonicFactory } from 'ulid';
import { getRandomValues } from 'expo-crypto';
import type { ParsedNote } from './types';

export type { NoteType, ParsedNote } from './types';

// ulid's default PRNG detection fails where crypto.getRandomValues is missing (React Native).
const prng = () => {
  const buf = new Uint32Array(1);
  getRandomValues(buf);
  return buf[0] / 0x100000000;
};
// Monotonic: ids stay unique even within one millisecond (or with a constant test PRNG).
export const newUlid = monotonicFactory(prng);

const FRONTMATTER = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/;
const KNOWN = ['id', 'type', 'created', 'updated', 'tags'];

// Reading YAML is the slow part of opening a file, and the same headers are asked for again and again
// (the index, the conflict count, finding a record by its id): each header text is read once.
const headers = new Map<string, unknown>();
const MAX_HEADERS = 20_000; // far more than the files; edits leave old headers behind, so start over then
const UNREADABLE = Symbol('unreadable');

const copyOf = (v: unknown): unknown => {
  if (Array.isArray(v)) return v.map(copyOf);
  if (v instanceof Date) return new Date(v);
  if (v === null || typeof v !== 'object') return v;
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(v)) out[k] = copyOf((v as Record<string, unknown>)[k]);
  return out;
};

/** The header's fields, the caller's own copy; null when it can't be read or is not a list of fields. */
function readHeader(text: string): Record<string, unknown> | null {
  let data = headers.get(text);
  if (data === undefined) {
    try {
      data = parse(text) ?? {};
      if (typeof data !== 'object' || Array.isArray(data)) data = UNREADABLE;
    } catch {
      data = UNREADABLE;
    }
    if (headers.size >= MAX_HEADERS) headers.clear();
    headers.set(text, data);
  }
  return data === UNREADABLE ? null : (copyOf(data) as Record<string, unknown>);
}

/** Forgets every header read so far: closing Private leaves nothing readable behind. */
export const forgetHeaders = () => headers.clear();

function str(v: unknown): string | null {
  if (typeof v === 'string') return v;
  if (v instanceof Date) return v.toISOString();
  return null;
}

export function parseNote(text: string): ParsedNote {
  const plain: ParsedNote = {
    id: null,
    type: 'note',
    created: null,
    updated: null,
    tags: [],
    extra: {},
    body: text,
    hadFrontmatter: false,
  };
  const m = FRONTMATTER.exec(text);
  if (!m) return plain;
  const d = readHeader(m[1]);
  if (!d) return plain;
  const extra: Record<string, unknown> = {};
  for (const k of Object.keys(d)) if (!KNOWN.includes(k)) extra[k] = d[k];
  return {
    id: str(d.id),
    type: typeof d.type === 'string' && d.type ? d.type : 'note',
    created: str(d.created),
    updated: str(d.updated),
    tags: Array.isArray(d.tags) ? d.tags.map(String) : [],
    extra,
    body: text.slice(m[0].length),
    hadFrontmatter: true,
  };
}

export function serializeNote(n: ParsedNote): string {
  const fm: Record<string, unknown> = {
    id: n.id ?? newUlid(),
    type: n.type,
    created: n.created ?? new Date().toISOString(),
  };
  if (n.updated) fm.updated = n.updated;
  if (n.tags.length) fm.tags = n.tags;
  for (const k of Object.keys(n.extra)) if (!KNOWN.includes(k)) fm[k] = n.extra[k];
  return `---\n${stringify(fm)}---\n${n.body}`;
}

/**
 * The raw frontmatter object and the body, or null when the text has no usable frontmatter
 * (missing, invalid YAML, or not a mapping). Every field is kept as written.
 */
export function splitFrontmatter(text: string): { fields: Record<string, unknown>; body: string } | null {
  const m = FRONTMATTER.exec(text);
  if (!m) return null;
  const fields = readHeader(m[1]);
  return fields && { fields, body: text.slice(m[0].length) };
}

/** The first line with text; a heading's #s go (only a heading: "# Title", not "#hashtag"). */
export function extractTitle(body: string): string {
  for (const line of body.split(/\r?\n/)) {
    const t = line.trim();
    if (t)
      return t
        .replace(/^#+(\s+|$)/, '')
        .replace(/<\/?u>/g, '')
        .trim();
  }
  return '';
}

/** The text with every ticked box empty again. */
export const untick = (body: string): string => body.replace(/^(\s*[-*+] )\[[xX]\]/gm, '$1[ ]');
