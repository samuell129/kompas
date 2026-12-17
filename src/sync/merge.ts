// Field-by-field merge of two versions of one file (spec 5.3).
//
// `base` is the last version both devices had (the sync engine's baseContent), or null when the two
// files were created separately (a day file made offline on both devices): then it acts as an empty
// note. A frontmatter field changed on one side only takes that side's value; changed on both sides
// to different values is a real conflict. The body merges only if one side changed it.
import { stringify } from 'yaml';
import { splitFrontmatter as split } from '../model/note';

export type MergeResult = { ok: true; content: string } | { ok: false };

// Values compare as a whole (a list or an object is one value). undefined = the field is absent.
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

const CONFLICT = Symbol('conflict');

/** The merged value of one field, or CONFLICT when both sides changed it differently. */
function pick(base: unknown, local: unknown, remote: unknown): unknown {
  if (same(local, remote)) return remote;
  if (same(local, base)) return remote; // only the remote side changed it
  if (same(remote, base)) return local; // only the local side changed it
  return CONFLICT;
}

type Row = Record<string, unknown> & { id: string };
/** A list whose every item is an object with a string id (Money's transactions, trades, bills…). */
const isRows = (v: unknown): v is Row[] =>
  Array.isArray(v) && v.length > 0 && v.every((x) => !!x && typeof x === 'object' && typeof (x as Row).id === 'string');

/**
 * Two versions of a list of rows, merged row by row (spec risk 6): a row added on either side is kept,
 * a row removed on one side and untouched on the other goes, a row changed on one side takes that
 * change. The same row changed differently on both sides is a real conflict. Remote order first.
 */
function pickRows(base: unknown, local: unknown, remote: unknown): unknown {
  const listed = [base, local, remote].filter((v) => v !== undefined);
  if (!listed.length || !listed.every((v) => isRows(v) || (Array.isArray(v) && v.length === 0))) return CONFLICT;
  const byId = (v: unknown) => new Map(((v as Row[] | undefined) ?? []).map((r) => [r.id, r]));
  const b = byId(base);
  const l = byId(local);
  const r = byId(remote);
  const ids = [...r.keys()];
  for (const id of [...l.keys(), ...b.keys()]) if (!ids.includes(id)) ids.push(id);
  const out: Row[] = [];
  for (const id of ids) {
    const v = pick(b.get(id), l.get(id), r.get(id));
    if (v === CONFLICT) return CONFLICT;
    if (v !== undefined) out.push(v as Row);
  }
  return out;
}

function later(a: unknown, b: unknown): unknown {
  if (typeof a !== 'string') return b;
  if (typeof b !== 'string') return a;
  return a > b ? a : b;
}

export function mergeNote(base: string | null, local: string, remote: string): MergeResult {
  const b = base === null ? { fields: {}, body: '' } : split(base);
  const l = split(local);
  const r = split(remote);
  if (!b || !l || !r) return { ok: false };

  // Keys in the remote file's order, then the ones only the local file (or the base) has.
  const keys = [...Object.keys(r.fields)];
  for (const k of [...Object.keys(l.fields), ...Object.keys(b.fields)]) if (!keys.includes(k)) keys.push(k);

  const out: Record<string, unknown> = {};
  for (const k of keys) {
    let v: unknown;
    if (k === 'id' || k === 'created') {
      v = r.fields[k] ?? l.fields[k]; // the file on OneDrive keeps its identity
    } else if (k === 'updated') {
      v = later(l.fields[k], r.fields[k]);
    } else {
      v = pick(b.fields[k], l.fields[k], r.fields[k]);
      if (v === CONFLICT) v = pickRows(b.fields[k], l.fields[k], r.fields[k]);
      if (v === CONFLICT) return { ok: false };
    }
    if (v !== undefined) out[k] = v;
  }

  const body = pick(b.body, l.body, r.body);
  if (body === CONFLICT) return { ok: false };

  return { ok: true, content: `---\n${stringify(out)}---\n${body as string}` };
}
