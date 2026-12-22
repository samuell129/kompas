// Reading and writing a file whose path is its identity (a day file, the shared settings).
// Both devices write the same path; the sync engine merges them (src/model/paths.ts).
import type { Store } from '../store/types';
import type { FileRecord } from './types';
import { withStoreLock } from '../store/lock';
import { newUlid, parseNote, serializeNote, splitFrontmatter } from './note';

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** The live record at `path` (case-insensitive), or null. */
export async function findByPath(store: Store, path: string): Promise<FileRecord | null> {
  const key = path.toLowerCase();
  const hit = (await store.getAll()).find((r) => !r.deleted && r.path.toLowerCase() === key);
  return hit ? store.get(hit.localId) : null; // as the database has it now (another window may have written)
}

/**
 * Changes the file's own fields (everything but id/type/created/updated/tags). The file is created
 * at exactly `path` the first time a change sets something; a change that returns the same fields
 * writes nothing. Throws, writing nothing, when the existing file's header can't be read.
 */
export function updateFixedFile(
  store: Store,
  path: string,
  type: string,
  change: (fields: Record<string, unknown>) => Record<string, unknown>,
  now: () => Date,
): Promise<void> {
  return withStoreLock(store, async () => {
    const r = await findByPath(store, path);
    // A header that is there but can't be read (say a typo made in Obsidian) would parse as "no
    // fields": writing now would reset every value. Refuse until the file is fixed.
    if (r && /^\s*---\r?\n/.test(r.content) && !splitFrontmatter(r.content)) {
      throw new Error(`${path}: the header can't be read, fix it in the file first`);
    }
    const p = r ? parseNote(r.content) : null;
    const before = p?.extra ?? {};
    const after = change({ ...before });
    if (same(before, after)) return;
    const iso = now().toISOString();
    const content = serializeNote({
      id: p?.id ?? null,
      type,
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
      localId: newUlid(),
      driveItemId: null,
      path,
      content,
      baseContent: null,
      remoteETag: null,
      remoteCTag: null,
      dirty: true,
      pendingRename: null,
      deleted: false,
    });
  });
}
