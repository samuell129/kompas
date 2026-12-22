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
  let data: unknown;
  try {
    data = parse(m[1]);
  } catch {
    return plain;
  }
  if (data === null || data === undefined) data = {};
  if (typeof data !== 'object' || Array.isArray(data)) return plain;
  const d = data as Record<string, unknown>;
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
  let data: unknown;
  try {
    data = parse(m[1]);
  } catch {
    return null;
  }
  if (data === null || data === undefined) data = {};
  if (typeof data !== 'object' || Array.isArray(data)) return null;
  return { fields: data as Record<string, unknown>, body: text.slice(m[0].length) };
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
