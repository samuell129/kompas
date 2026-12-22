// Saving what was typed in a box without losing what another device wrote there meanwhile. Each edit
// carries the text its box started from. When the file still holds that text, the edit is written; when
// it holds something else, the file stays as it is and the typed text goes to a conflict copy, which the
// Conflicts screen shows. More typing in the same box goes to the same copy.
import type { Store } from '../store/types';
import { makeConflictCopy } from '../sync/decide';
import { CONFLICT_FIELDS, TEXT_FIELD } from './conflictFields';
import { uniqueName } from './naming';
import { newUlid, parseNote, serializeNote } from './note';
import type { FileRecord } from './types';

/** `null` = the text below the header. */
export type TypedField = string | null;

export interface TypedEdit {
  field: TypedField;
  value: unknown;
  /** What the file may hold for the edit to be written over it; null = anything (a tick, a choice). */
  bases: () => unknown[] | null;
  /** How the box reads the file's value (a list shown as text); the value itself when not given. */
  read?: (stored: unknown) => unknown;
  /** The conflict copy that earlier typing in this box went to. */
  copyId: () => string | undefined;
  /** Told, inside the lock, where the edit went: a conflict copy's local id, or null for the file itself. */
  saved: (copyId: string | null) => void;
}

const isEmpty = (v: unknown) => v === undefined || v === null || v === '' || v === false || (Array.isArray(v) && v.length === 0);

function plain(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(plain);
  if (v === null || typeof v !== 'object' || v instanceof Date) return v;
  const o = v as Record<string, unknown>;
  return Object.fromEntries(
    Object.keys(o)
      .filter((k) => !isEmpty(o[k]))
      .sort()
      .map((k) => [k, plain(o[k])]),
  );
}

/** The same value to a person: spaces around a text, a missing field and an empty one make no difference. */
export function sameTyped(a: unknown, b: unknown): boolean {
  const key = (v: unknown) =>
    isEmpty(v) ? '' : typeof v === 'string' ? v.trim() : typeof v === 'object' ? JSON.stringify(plain(v)) : String(v);
  return key(a) === key(b);
}

type Note = ReturnType<typeof parseNote>;

function put(p: Note, field: TypedField, value: unknown) {
  if (field === null) p.body = String(value ?? '');
  else if (isEmpty(value)) delete p.extra[field];
  else p.extra[field] = value;
}

/**
 * Writes the edits to the file `r`, or to a conflict copy where they clash. True when a new conflict copy
 * was made. Call inside the store's lock, with the file as the store has it now.
 */
export async function writeTyped(store: Store, r: FileRecord, edits: TypedEdit[], at: Date, deviceTag: string): Promise<boolean> {
  const p = parseNote(r.content);
  const clashing: TypedEdit[] = [];
  const written: TypedEdit[] = [];
  let changed = false;
  for (const e of edits) {
    const raw = e.field === null ? p.body : p.extra[e.field];
    const stored = e.read ? e.read(raw) : raw;
    const bases = e.bases();
    if (bases && !sameTyped(stored, e.value) && !bases.some((b) => sameTyped(stored, b))) {
      if (!sameTyped(e.value, bases[0])) clashing.push(e); // else nothing was typed: the newer text stays
      continue;
    }
    written.push(e);
    if (JSON.stringify(raw) === JSON.stringify(e.value) || (isEmpty(raw) && isEmpty(e.value))) continue;
    put(p, e.field, e.value);
    changed = true;
  }

  // The copy first: a crash in between repeats text, never loses it.
  let made: FileRecord | null = null;
  for (const e of clashing) {
    const id = e.copyId() ?? made?.localId;
    const old = id ? await store.get(id) : null;
    const live = old && !old.deleted && parseNote(old.content).extra.conflictOf != null ? old : null;
    const c = parseNote(live ? live.content : r.content);
    put(c, e.field, e.value);
    c.updated = at.toISOString();
    const name = e.field ?? TEXT_FIELD;
    const before = Array.isArray(c.extra[CONFLICT_FIELDS]) ? (c.extra[CONFLICT_FIELDS] as unknown[]) : [];
    if (!before.includes(name)) c.extra[CONFLICT_FIELDS] = [...before, name];
    if (live) {
      await store.put({ ...live, content: serializeNote(c), dirty: true });
      e.saved(live.localId);
      continue;
    }
    const copy = makeConflictCopy(serializeNote(c), r.path, deviceTag, at, p.id);
    const slash = copy.path.lastIndexOf('/');
    const taken = new Set((await store.getAll()).filter((x) => !x.deleted).map((x) => x.path));
    made = {
      localId: newUlid(),
      driveItemId: null,
      path: uniqueName(copy.path.slice(0, slash), copy.path.slice(slash + 1).replace(/\.md$/i, ''), taken),
      content: copy.content,
      baseContent: null,
      remoteETag: null,
      remoteCTag: null,
      dirty: true,
      pendingRename: null,
      deleted: false,
    };
    await store.put(made);
    e.saved(made.localId);
  }

  if (changed) {
    p.updated = at.toISOString();
    await store.put({ ...r, content: serializeNote(p), dirty: true });
  }
  for (const e of written) e.saved(null);
  return made !== null;
}

/** What waits to be saved from one page's boxes, and where the earlier typing of each box went. */
export function createTypedQueue() {
  const waiting = new Map<TypedField, { value: unknown; base: unknown; checked: boolean; read?: (v: unknown) => unknown }>();
  const past = new Map<TypedField, { base: unknown; written?: unknown; copyId?: string }>();
  return {
    /** `base`: what the box showed before the typing; without it the value is written over anything. */
    type(field: TypedField, value: unknown, ...[base, read]: [] | [base: unknown, read?: (v: unknown) => unknown]) {
      waiting.set(field, { value, base, checked: base !== undefined, read });
    },
    /** Takes everything that waits, to be written. */
    take(): TypedEdit[] {
      const edits = [...waiting.entries()].map(([field, w]): TypedEdit => {
        // Of the same typing (the box still counts from the same text). Read when the edit is written: a
        // save before it may only just have finished.
        const same = () => {
          const x = past.get(field);
          return x && sameTyped(x.base, w.base) ? x : undefined;
        };
        return {
          field,
          value: w.value,
          read: w.read,
          bases: () => {
            if (!w.checked) return null;
            const x = same();
            return x && 'written' in x ? [w.base, x.written] : [w.base];
          },
          copyId: () => same()?.copyId,
          saved: (copyId) => past.set(field, copyId ? { ...same(), base: w.base, copyId } : { base: w.base, written: w.value }),
        };
      });
      waiting.clear();
      return edits;
    },
  };
}
