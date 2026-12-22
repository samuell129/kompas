// Undo of a delete: the file comes back as it was, whatever sync did meanwhile.
import { createMemoryStore } from '../../src/store';
import { createNotesService } from '../../src/notes/notesService';
import { createRecordService } from '../../src/records/records';

const make = () => {
  const store = createMemoryStore();
  return { store, records: createRecordService(store), notes: createNotesService(store, 'pc') };
};
const live = async (store: ReturnType<typeof createMemoryStore>) => (await store.getAll()).filter((r) => !r.deleted);

test('a never-uploaded record comes back with the same text, id and place', async () => {
  const { store, records } = make();
  const id = await records.create('tasks', 'task', 'Buy milk', { title: 'Buy milk' });
  const [before] = await live(store);
  const gone = await records.remove(id);
  expect(await live(store)).toEqual([]);
  await records.restore(gone);
  expect(await live(store)).toEqual([before]);
});

test('an uploaded note not yet deleted in OneDrive only loses its deleted mark', async () => {
  const { store, notes } = make();
  const n = await notes.createNote();
  await store.put({ ...(await store.get(n.localId))!, driveItemId: 'D1', remoteCTag: 'c', dirty: false });
  const before = await store.get(n.localId);
  const gone = await notes.deleteFile(n.localId);
  expect((await store.get(n.localId))!.deleted).toBe(true);
  await notes.restore(gone);
  expect(await store.get(n.localId)).toEqual(before);
});

test('already deleted in OneDrive: it is uploaded again as a new file', async () => {
  const { store, notes } = make();
  const n = await notes.createNote();
  await store.put({ ...(await store.get(n.localId))!, driveItemId: 'D1', remoteCTag: 'c', baseContent: 'x', dirty: false });
  const gone = await notes.deleteFile(n.localId);
  await store.remove(n.localId); // the sync engine finished the delete
  await notes.restore(gone);
  const r = (await store.get(n.localId))!;
  expect(r).toMatchObject({
    content: gone.content,
    path: gone.path,
    driveItemId: null,
    remoteCTag: null,
    baseContent: null,
    dirty: true,
    deleted: false,
  });
});

test('its name was taken meanwhile: both files stay, under two names', async () => {
  const { store, records } = make();
  const a = await records.create('tasks', 'task', 'Buy milk', { title: 'Buy milk' });
  const [r] = await live(store);
  await store.put({ ...r, driveItemId: 'D1' });
  const gone = await records.remove(a);
  await records.create('tasks', 'task', 'Buy milk', { title: 'Buy milk' });
  await records.restore(gone);
  expect((await live(store)).map((x) => x.path).sort()).toEqual(['tasks/buy-milk-2.md', 'tasks/buy-milk.md']);
  expect((await store.getAll()).filter((x) => x.deleted)).toHaveLength(1); // the old OneDrive file still goes
});

test('restoring twice, or a file sync brought back itself, changes nothing', async () => {
  const { store, records } = make();
  const id = await records.create('tasks', 'task', 'A', { title: 'A' });
  const gone = await records.remove(id);
  await records.restore(gone);
  await records.restore(gone);
  expect(await live(store)).toHaveLength(1);
});
