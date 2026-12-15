import { createMemoryStore } from '../../src/store';
import type { FileRecord } from '../../src/model/types';
import { addWall, isWallPath, listWalls, MAX_WALL_CHARS, removeWall, wallFile, wallUri } from '../../src/ui/wallGallery';

const URI = 'data:image/jpeg;base64,AAAA';
const now = () => new Date('2026-12-15T10:00:00.000Z');

const rec = (localId: string, path: string, content: string, more: Partial<FileRecord> = {}): FileRecord => ({
  localId,
  driveItemId: null,
  path,
  content,
  baseContent: null,
  remoteETag: null,
  remoteCTag: null,
  dirty: false,
  pendingRename: null,
  deleted: false,
  ...more,
});

test('only files directly in walls/ are wallpapers', () => {
  expect(isWallPath('walls/01ABC.md')).toBe(true);
  expect(isWallPath('Walls/01ABC.md')).toBe(true);
  expect(isWallPath('notes/walls.md')).toBe(false);
  expect(isWallPath('walls.md')).toBe(false);
});

test('a wallpaper file is frontmatter plus the picture as a data URI, and reads back', () => {
  const text = wallFile('01ABC', URI, now());
  expect(text).toBe(`---\nid: 01ABC\ntype: wallpaper\ncreated: 2026-12-15T10:00:00.000Z\n---\n${URI}\n`);
  expect(wallUri(text)).toBe(URI);
});

test('a file without a picture reads as none', () => {
  expect(wallUri('---\nid: x\n---\nhello')).toBeNull();
  expect(wallUri('just text')).toBeNull();
});

test('adding makes a new file that sync will upload; the gallery lists live ones oldest first', async () => {
  const store = createMemoryStore();
  const a = await addWall(store, URI, now);
  const b = await addWall(store, 'data:image/jpeg;base64,BBBB', now);
  const all = await store.getAll();
  expect(all.find((r) => r.path === `walls/${a}.md`)).toMatchObject({ dirty: true, driveItemId: null, deleted: false });
  await store.put(rec('n', 'notes/x.md', '---\nid: n\n---\nhi'));
  await store.put(rec('gone', 'walls/00OLD.md', wallFile('00OLD', URI, now()), { deleted: true }));
  expect(listWalls(await store.getAll()).map((w) => w.id)).toEqual([a, b]);
  expect(listWalls(await store.getAll())[0].uri).toBe(URI);
});

test('two devices adding at once never pick the same file name', async () => {
  const store = createMemoryStore();
  const ids = await Promise.all([addWall(store, URI, now), addWall(store, URI, now)]);
  expect(new Set(ids).size).toBe(2);
});

test('a picture too big for one upload is refused', async () => {
  const store = createMemoryStore();
  await expect(addWall(store, 'data:image/jpeg;base64,' + 'A'.repeat(MAX_WALL_CHARS), now)).rejects.toThrow(/too large/);
  expect(await store.getAll()).toEqual([]);
});

test('removing a never-uploaded picture drops it; an uploaded one is marked deleted so sync removes it everywhere', async () => {
  const store = createMemoryStore();
  const id = await addWall(store, URI, now);
  await removeWall(store, id);
  expect(await store.getAll()).toEqual([]);

  await store.put(rec('u', 'walls/01UP.md', wallFile('01UP', URI, now()), { driveItemId: 'D1' }));
  await removeWall(store, '01UP');
  expect(await store.get('u')).toMatchObject({ deleted: true });
  expect(listWalls(await store.getAll())).toEqual([]);
});
