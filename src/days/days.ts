// Day files: one file per day at days/YYYY-MM-DD.md (spec 5.1, 8.1). The path is the day's identity,
// so both devices write the same file and the sync engine merges them.
import type { Store } from '../store/types';
import { parseNote } from '../model/note';
import { findByPath, typeInFixedFile, updateFixedFile } from '../model/fixedFile';
import type { TypedEdit } from '../model/typedSave';

export const dayPath = (key: string): string => `days/${key}.md`;

export interface DayFile {
  fields: Record<string, unknown>; // the day's own fields (habits, weight…), without id/type/created/updated/tags
  body: string;
}

export function createDayService(store: Store, now: () => Date = () => new Date(), deviceTag = 'device') {
  return {
    async get(key: string): Promise<DayFile | null> {
      const r = await findByPath(store, dayPath(key));
      if (!r) return null;
      const p = parseNote(r.content);
      return { fields: p.extra, body: p.body };
    },

    /** Changes a day's fields; the file is created the first time something is set. */
    update(key: string, change: (fields: Record<string, unknown>) => Record<string, unknown>): Promise<void> {
      return updateFixedFile(store, dayPath(key), 'day', change, now);
    },

    /** Saves what was typed in its boxes; true when some of it went to a new conflict copy. */
    saveTyped: (key: string, edits: TypedEdit[]): Promise<boolean> => typeInFixedFile(store, dayPath(key), 'day', edits, now, deviceTag),
  };
}
