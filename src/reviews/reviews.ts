// Review files (spec 5.1, 8.1, 8.16): one per period at reviews/<key>.md (2026-W50, 2026-12, 2026-Q4,
// 2026). Like day files, the path is the identity, so both devices write the same file and the sync
// merges it field by field. The focus checklist is keyed field pairs (focus-<key>, focusDone-<key>).
import type { Store } from '../store/types';
import { findByPath, typeInFixedFile, updateFixedFile } from '../model/fixedFile';
import type { TypedEdit } from '../model/typedSave';
import { parseNote } from '../model/note';
import { keyedItems, type ItemKeys } from '../tasks/lists';
import type { PeriodKind } from './period';

export const reviewPath = (key: string): string => `reviews/${key}.md`;

/** The owner's text fields per kind, labels verbatim (spec 8.1). */
export const REVIEW_TEXT: Record<PeriodKind, { key: string; label: string }[]> = {
  week: [
    { key: 'wentWell', label: 'Co se povedlo' },
    { key: 'hard', label: 'Co bylo těžké' },
    { key: 'grateful', label: 'Za co jsem vděčný' },
  ],
  month: [
    { key: 'highlights', label: 'Highlights' },
    { key: 'lessons', label: 'Lekce' },
  ],
  quarter: [
    { key: 'wins', label: 'Wins' },
    { key: 'lessons', label: 'Lessons' },
  ],
  year: [
    { key: 'wins', label: 'Wins' },
    { key: 'lessons', label: 'Lessons' },
  ],
};

export const REVIEW_CHECKLIST: Record<PeriodKind, string> = {
  week: 'Fokus na příští týden',
  month: 'Cíle na další měsíc',
  quarter: 'Fokus',
  year: 'Fokus',
};

export const FOCUS_KEYS: ItemKeys = { item: 'focus', done: 'focusDone' };

const TEXT_KEYS = new Set(Object.values(REVIEW_TEXT).flatMap((fs) => fs.map((f) => f.key)));

/** True when the review holds anything: a non-blank text field or a focus item. */
export function reviewWritten(fields: Record<string, unknown> | null): boolean {
  if (!fields) return false;
  if (keyedItems(fields, FOCUS_KEYS).length) return true;
  return Object.entries(fields).some(([k, v]) => TEXT_KEYS.has(k) && typeof v === 'string' && v.trim() !== '');
}

export function createReviewService(store: Store, now: () => Date = () => new Date(), deviceTag = 'device') {
  return {
    async get(key: string): Promise<{ fields: Record<string, unknown>; body: string } | null> {
      const r = await findByPath(store, reviewPath(key));
      if (!r) return null;
      const p = parseNote(r.content);
      return { fields: p.extra, body: p.body };
    },

    /** Changes a review's fields; the file is created the first time something is set. */
    update(key: string, change: (fields: Record<string, unknown>) => Record<string, unknown>): Promise<void> {
      return updateFixedFile(store, reviewPath(key), 'review', change, now);
    },

    /** Saves what was typed in its boxes; true when some of it went to a new conflict copy. */
    saveTyped: (key: string, edits: TypedEdit[]): Promise<boolean> =>
      typeInFixedFile(store, reviewPath(key), 'review', edits, now, deviceTag),
  };
}
