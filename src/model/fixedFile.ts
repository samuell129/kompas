// Reading and writing a file whose path is its identity (a day file, the shared settings).
// Both devices write the same path; the sync engine merges them (src/model/paths.ts).
import type { Store } from '../store/types';
import type { FileRecord } from './types';
import { withStoreLock } from '../store/lock';
import { newUlid, parseNote, serializeNote, splitFrontmatter } from './note';
import { writeTyped, type TypedEdit } from './typedSave';

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** The live record at `path` (case-insensitive), or null. */
export async function findByPath(store: Store, path: string): Promise<FileRecord | null> {
  const key = path.toLowerCase();
  const hit = (await store.getAll()).find((r) => !r.deleted && r.path.toLowerCase() === key);
  return hit ? store.get(hit.localId) : null; // as the database has it now (another window may have written)
}

/** Refuses a file whose header is there but can't be read (say a typo made in Obsidian): it would parse as
 *  "no fields", and writing now would reset every value. */
function mustRead(r: FileRecord | null, path: string) {
  if (r && /^\s*---\r?\n/.test(r.content) && !splitFrontmatter(r.content)) {
    throw new Error(`${path}: the header can't be read, fix it in the file first`);
  }
}

/**
 * Saves what was typed in the file's boxes (model/typedSave.ts); true when some of it went to a new
 * conflict copy. The file is created when there is none yet.
 */
export function typeInFixedFile(
  store: Store,
  path: string,
  type: string,
  edits: TypedEdit[],
  now: () => Date,
  deviceTag: string,
): Promise<boolean> {
  return withStoreLock(store, async () => {
    const r = await findByPath(store, path);
    mustRead(r, path);
    if (r) return writeTyped(store, r, edits, now(), deviceTag);
    await change(
      store,
      path,
      type,
      (f) =>
        Object.fromEntries(
          [...Object.entries(f), ...edits.map((e) => [e.field, e.value])].filter(([, v]) => v !== '' && v !== null && v !== undefined),
        ) as Record<string, unknown>,
      now,
    );
    for (const e of edits) e.saved(null);
    return false;
  });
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
  fn: (fields: Record<string, unknown>) => Record<string, unknown>,
  now: () => Date,
): Promise<void> {
  return withStoreLock(store, () => change(store, path, type, fn, now));
}

async function change(
  store: Store,
  path: string,
  type: string,
  fn: (fields: Record<string, unknown>) => Record<string, unknown>,
  now: () => Date,
): Promise<void> {
  const r = await findByPath(store, path);
  mustRead(r, path);
  const p = r ? parseNote(r.content) : null;
  const before = p?.extra ?? {};
  const after = fn({ ...before });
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
}
