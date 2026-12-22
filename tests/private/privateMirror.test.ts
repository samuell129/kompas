// While Private is open, a decrypted copy of the private notes lives in memory, and the usual editor works
// on it; every change goes back to the real store encrypted. The real store (and so OneDrive) never
// holds readable text.
import { retryFailed } from '../../src/ui/notice';
import { newUlid, parseNote } from '../../src/model/note';
import type { FileRecord } from '../../src/model/types';
import { openPrivateMirror } from '../../src/private/privateMirror';
import { createVault, decryptText, encryptText, makePrivateFile, readPrivateFile } from '../../src/private/vaultCrypto';
import { createMemoryStore } from '../../src/store';
import type { Store } from '../../src/store/types';

const SECRET = 'Passport 123456';
const noteText = (folder: string, body: string) => `---\ntype: note\nfolder: ${folder}\ntags: []\n---\n${body}`;

async function seed(real: Store, key: CryptoKey, folder: string, body: string, driveItemId: string | null = null) {
  const localId = newUlid();
  const rec: FileRecord = {
    localId,
    driveItemId,
    path: `private/${localId}.md`,
    content: makePrivateFile(folder, await encryptText(key, noteText(folder, body))),
    baseContent: null,
    remoteETag: null,
    remoteCTag: null,
    dirty: false,
    pendingRename: null,
    deleted: false,
  };
  await real.put(rec);
  return localId;
}
const plainIn = async (real: Store) => (await real.getAll()).map((r) => r.content).join('\n');
async function bodyIn(real: Store, key: CryptoKey, localId: string) {
  const r = (await real.get(localId))!;
  return parseNote(await decryptText(key, readPrivateFile(r.content)!.data)).body;
}

let key: CryptoKey;
beforeAll(async () => {
  key = (await createVault('correct horse battery', 1000)).key;
});

test('opens with every private note decrypted, under the same id; plain notes are not in it', async () => {
  const real = createMemoryStore();
  const id = await seed(real, key, 'id', `# Passport\n\n${SECRET}`);
  await real.put({ ...(await real.get(id))!, localId: 'plain', path: 'notes/a.md', content: '# Shopping' });
  const m = await openPrivateMirror(real, key, 'pc');
  const all = await m.store.getAll();
  expect(all.map((r) => r.localId)).toEqual([id]);
  expect(parseNote(all[0].content).body).toContain(SECRET);
  expect(parseNote(all[0].content).extra.folder).toBe('id');
  await m.close();
});

test('editing, a new note and deleting all reach the real store encrypted, never readable', async () => {
  const real = createMemoryStore();
  const id = await seed(real, key, 'id', '# Passport');
  const gone = await seed(real, key, 'id', '# Old card', 'drive-1');
  const m = await openPrivateMirror(real, key, 'pc');

  await m.service.saveBody(id, `# Passport\n\n${SECRET}`);
  const made = await m.service.createNote({ folder: 'conversations' });
  await m.service.saveBody(made.localId, '# Talk with Petr\n\nHe said yes');
  await m.service.deleteFile(gone);
  await m.settled();

  expect(await bodyIn(real, key, id)).toContain(SECRET);
  expect((await real.get(id))!.dirty).toBe(true);
  const created = (await real.get(made.localId))!;
  expect(created.path).toBe(`private/${made.localId}.md`);
  expect(readPrivateFile(created.content)!.folder).toBe('conversations');
  expect(await bodyIn(real, key, made.localId)).toContain('He said yes');
  expect((await real.get(gone))!.deleted).toBe(true); // synced before: sync removes it from OneDrive

  const everything = await plainIn(real);
  for (const word of [SECRET, 'Passport', 'Petr', 'He said yes', 'Old card']) expect(everything).not.toContain(word);
  await m.close();
});

test('a change from the other device (sync) shows in the open copy', async () => {
  const real = createMemoryStore();
  const id = await seed(real, key, 'id', '# Passport');
  const m = await openPrivateMirror(real, key, 'pc');
  const r = (await real.get(id))!;
  await real.put({ ...r, content: makePrivateFile('id', await encryptText(key, noteText('id', '# Passport\n\nRenewed 2027'))) });
  await m.settled();
  expect(parseNote((await m.store.get(id))!.content).body).toContain('Renewed 2027');
  await m.close();
});

test('close saves what was still waiting, then empties the copy without deleting anything', async () => {
  const real = createMemoryStore();
  const id = await seed(real, key, 'id', '# Passport');
  const m = await openPrivateMirror(real, key, 'pc');
  void m.service.saveBody(id, '# Passport\n\nlast words');
  await m.close();
  expect(await m.store.getAll()).toEqual([]);
  expect(await bodyIn(real, key, id)).toContain('last words');
  expect((await real.get(id))!.deleted).toBe(false);
});

test.each([null, 'drive-1'])('Undo of a delete brings the private note back, once and still encrypted (OneDrive id %s)', async (drive) => {
  const real = createMemoryStore();
  const id = await seed(real, key, 'id', `# Passport\n\n${SECRET}`, drive);
  const m = await openPrivateMirror(real, key, 'pc');
  const gone = await m.service.deleteFile(id);
  await m.settled();
  expect((await real.getAll()).filter((r) => !r.deleted)).toEqual([]);
  await m.service.restore(gone);
  await m.settled();
  await m.settled();
  const live = (await real.getAll()).filter((r) => !r.deleted);
  expect(live).toHaveLength(1);
  expect(live[0].driveItemId).toBe(drive); // the same file, not a second one beside it
  expect(await bodyIn(real, key, live[0].localId)).toContain(SECRET);
  expect(await plainIn(real)).not.toContain('123456');
  await m.close();
});

test('a private save that failed is told and written on the next try', async () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  const real = createMemoryStore();
  const id = await seed(real, key, 'id', '# Passport');
  const m = await openPrivateMirror(real, key, 'pc');
  jest.spyOn(real, 'put').mockRejectedValueOnce(new Error('disk full'));
  await m.service.saveBody(id, '# Passport 2');
  await m.settled();
  expect(await bodyIn(real, key, id)).toBe('# Passport');
  retryFailed();
  await m.settled();
  await new Promise((r) => setTimeout(r, 50));
  expect(await bodyIn(real, key, id)).toBe('# Passport 2');
  await m.close();
  warn.mockRestore();
});
