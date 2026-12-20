// Make private, make plain, and the notes of a deleted folder (docs/mockups/folders.png, part 2).
import { parseNote } from '../../src/model/note';
import { createNotesService } from '../../src/notes/notesService';
import { folderNotesToPlain, makeFolderPrivate, privateCounts } from '../../src/private/privateFolders';
import { createVault, decryptText, readPrivateFile } from '../../src/private/vaultCrypto';
import { createMemoryStore } from '../../src/store';

let key: CryptoKey;
beforeAll(async () => {
  key = (await createVault('correct horse battery', 1000)).key;
});

async function setup() {
  const store = createMemoryStore();
  const service = createNotesService(store, 'pc');
  const a = await service.createNote({ folder: 'thoughts' });
  await service.saveBody(a.localId, '# Night walk\n\nI felt calm');
  await service.setTags(a.localId, ['calm']);
  const other = await service.createNote({ folder: 'growth' });
  await service.saveBody(other.localId, '# Deep Work');
  return { store, service, a, other };
}

test("make private: the folder's notes become encrypted files; other notes stay; nothing readable is left", async () => {
  const { store, service, other } = await setup();
  expect(await makeFolderPrivate(store, service, key, 'thoughts')).toBe(1);
  const live = (await store.getAll()).filter((r) => !r.deleted);
  expect(live.map((r) => r.path.split('/')[0]).sort()).toEqual(['notes', 'private']);
  expect(live.find((r) => r.localId === other.localId)).toBeTruthy();
  const file = live.find((r) => r.path.startsWith('private/'))!;
  expect(file.content).not.toContain('Night walk');
  expect(file.content).not.toContain('calm');
  const note = parseNote(await decryptText(key, readPrivateFile(file.content)!.data));
  expect(note.body).toContain('I felt calm');
  expect(note.tags).toEqual(['calm']);
  expect(privateCounts(live)).toEqual({ thoughts: 1 });
});

test('make plain again: back to ordinary notes in the folder, title and tags kept', async () => {
  const { store, service } = await setup();
  await makeFolderPrivate(store, service, key, 'thoughts');
  expect(await folderNotesToPlain(store, service, key, 'thoughts', true)).toBe(1);
  const live = (await store.getAll()).filter((r) => !r.deleted);
  expect(live.every((r) => r.path.startsWith('notes/'))).toBe(true);
  const back = live.map((r) => parseNote(r.content)).find((p) => p.body.includes('I felt calm'))!;
  expect(back.extra.folder).toBe('thoughts');
  expect(back.tags).toEqual(['calm']);
  expect(live.some((r) => r.path === 'notes/night-walk.md')).toBe(true);
});

test('a deleted private folder: its notes come out decrypted into Notes, outside any folder', async () => {
  const { store, service } = await setup();
  await makeFolderPrivate(store, service, key, 'thoughts');
  await folderNotesToPlain(store, service, key, 'thoughts', false);
  const back = (await store.getAll())
    .filter((r) => !r.deleted)
    .map((r) => parseNote(r.content))
    .find((p) => p.body.includes('I felt calm'))!;
  expect(back.extra.folder).toBeUndefined();
});
