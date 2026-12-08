// Day files: one file per day at days/YYYY-MM-DD.md (spec 5.1, 8.1). The path is the day's identity,
// so both devices write the same file; the sync engine merges them (src/model/paths.ts).
import type { Store } from '../store/types';
import { withStoreLock } from '../store/lock';
import { newUlid, parseNote, serializeNote } from '../model/note';

export const dayPath = (key: string): string => `days/${key}.md`;

export interface DayFile {
  fields: Record<string, unknown>; // the day's own fields (habits, weight…), without id/type/created/updated/tags
  body: string;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function createDayService(store: Store, now: () => Date = () => new Date()) {
  async function find(key: string) {
    const path = dayPath(key).toLowerCase();
    return (await store.getAll()).find((r) => !r.deleted && r.path.toLowerCase() === path) ?? null;
  }

  return {
    async get(key: string): Promise<DayFile | null> {
      const r = await find(key);
      if (!r) return null;
      const p = parseNote(r.content);
      return { fields: p.extra, body: p.body };
    },

    /**
     * Changes a day's fields. The file is created the first time a change sets something; a change
     * that returns the same fields writes nothing.
     */
    update(key: string, change: (fields: Record<string, unknown>) => Record<string, unknown>): Promise<void> {
      return withStoreLock(store, async () => {
        const r = await find(key);
        const p = r ? parseNote(r.content) : null;
        const before = p?.extra ?? {};
        const after = change({ ...before });
        if (same(before, after)) return;
        const iso = now().toISOString();
        const content = serializeNote({
          id: p?.id ?? null,
          type: 'day',
          created: p?.created ?? iso,
          updated: iso,
          tags: p?.tags ?? [],
          extra: after,
          body: p?.body ?? '',
          hadFrontmatter: true,
        });
        if (r) {
          await store.put({ ...r, content, dirty: true });
          return;
        }
        await store.put({
          localId: newUlid(), driveItemId: null, path: dayPath(key), content, baseContent: null,
          remoteETag: null, remoteCTag: null, dirty: true, pendingRename: null, deleted: false,
        });
      });
    },
  };
}
