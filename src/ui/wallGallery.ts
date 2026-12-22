// The owner's own background pictures, shared by every device through OneDrive (owner, 2026-12-15:
// option A). Each picture is one file walls/<ulid>.md: a small frontmatter, then the JPEG as a data
// URI, so the normal markdown sync carries it. A picture is never edited, only added or removed, so
// two devices adding at once make two files and never conflict. Which picture is the light or dark
// background stays a per-device choice (store meta).
import type { FileRecord } from '../model/types';
import type { Store } from '../store/types';
import { newUlid } from '../model/note';
import { withStoreLock } from '../store/lock';
import { isWallPath } from '../model/paths';
import { MAX_WALL_CHARS, TOO_BIG } from './wallSize';

export const WALLS_FOLDER = 'walls';
export { MAX_WALL_CHARS };

export interface WallPhoto {
  id: string;
  localId: string;
  uri: string;
}

export { isWallPath };

export function wallFile(id: string, dataUri: string, now: Date): string {
  return `---\nid: ${id}\ntype: wallpaper\ncreated: ${now.toISOString()}\n---\n${dataUri}\n`;
}

/** The picture in a wallpaper file, or null. Cheap: never parses the (large) body. */
export function wallUri(content: string): string | null {
  if (!content.startsWith('---')) return null;
  const end = content.indexOf('\n---', 3);
  if (end < 0) return null;
  const body = content.slice(end + 4).trim();
  return body.startsWith('data:image/') ? body : null;
}

const idOf = (path: string) => path.slice(path.indexOf('/') + 1, -'.md'.length);

/** Live pictures, oldest first (ulid names sort by time). */
export function listWalls(records: FileRecord[]): WallPhoto[] {
  const out: WallPhoto[] = [];
  for (const r of records) {
    if (r.deleted || !isWallPath(r.path)) continue;
    const uri = wallUri(r.content);
    if (uri) out.push({ id: idOf(r.path), localId: r.localId, uri });
  }
  return out.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** Adds a picture to the shared gallery; the next sync uploads it. Returns its id. */
export async function addWall(store: Store, dataUri: string, now: () => Date = () => new Date()): Promise<string> {
  if (dataUri.length > MAX_WALL_CHARS) throw new Error(TOO_BIG);
  const id = newUlid();
  await store.put({
    localId: newUlid(),
    driveItemId: null,
    path: `${WALLS_FOLDER}/${id}.md`,
    content: wallFile(id, dataUri, now()),
    baseContent: null,
    remoteETag: null,
    remoteCTag: null,
    dirty: true,
    pendingRename: null,
    deleted: false,
  });
  return id;
}

/** Removes a picture from every device: the next sync deletes the file in OneDrive. */
export function removeWall(store: Store, id: string): Promise<void> {
  return withStoreLock(store, async () => {
    const hit = (await store.getAll()).find((x) => !x.deleted && isWallPath(x.path) && idOf(x.path) === id);
    const r = hit && (await store.get(hit.localId));
    if (!r) return;
    if (r.driveItemId === null) await store.remove(r.localId);
    else await store.put({ ...r, deleted: true });
  });
}
