import { createMemoryStore } from '../../src/store';
import { parseNote } from '../../src/model/note';
import { createRecordService } from '../../src/records/records';

const now = () => new Date(2026, 11, 8, 9, 0);

async function setup() {
  const store = createMemoryStore();
  return { store, records: createRecordService(store, now) };
}
const live = async (store: ReturnType<typeof createMemoryStore>) => (await store.getAll()).filter((r) => !r.deleted);

test('create writes tasks/buy-milk.md with a ULID id, type task and the fields', async () => {
  const { store, records } = await setup();
  const id = await records.create('tasks', 'task', 'Buy milk', { title: 'Buy milk', status: 'open' }, 'From the shop');
  expect(id).toMatch(/^[0-9A-Z]{26}$/);
  const [r] = await live(store);
  expect(r.path).toBe('tasks/buy-milk.md');
  const p = parseNote(r.content);
  expect(p.id).toBe(id);
  expect(p.type).toBe('task');
  expect(p.extra).toEqual({ title: 'Buy milk', status: 'open' });
  expect(p.body.trim()).toBe('From the shop');
});

test('two tasks named "Buy milk" get buy-milk.md and buy-milk-2.md, different ids', async () => {
  const { store, records } = await setup();
  const a = await records.create('tasks', 'task', 'Buy milk', { title: 'Buy milk' });
  const b = await records.create('tasks', 'task', 'Buy milk', { title: 'Buy milk' });
  expect(a).not.toBe(b);
  expect((await live(store)).map((r) => r.path).sort()).toEqual(['tasks/buy-milk-2.md', 'tasks/buy-milk.md']);
});

test('update with an empty value deletes the field; an unchanged update writes nothing', async () => {
  const { store, records } = await setup();
  const id = await records.create('tasks', 'task', 'A', { title: 'A', due: '2026-12-10', dependsOn: ['x'] });
  await records.update(id, (f) => ({ ...f, due: '', dependsOn: [] }));
  const [r] = await live(store);
  expect(parseNote(r.content).extra).toEqual({ title: 'A' });
  await store.put({ ...r, dirty: false });
  await records.update(id, (f) => ({ ...f }));
  expect((await live(store))[0].dirty).toBe(false);
});

test('renaming the title keeps the path', async () => {
  const { store, records } = await setup();
  const id = await records.create('tasks', 'task', 'Old name', { title: 'Old name' });
  await records.update(id, (f) => ({ ...f, title: 'New name' }));
  const [r] = await live(store);
  expect(r.path).toBe('tasks/old-name.md');
  expect(parseNote(r.content).extra.title).toBe('New name');
});

test('setBody changes only the body', async () => {
  const { store, records } = await setup();
  const id = await records.create('projects', 'project', 'Kitchen', { name: 'Kitchen' });
  await records.setBody(id, 'Notes here');
  const p = parseNote((await live(store))[0].content);
  expect(p.body.trim()).toBe('Notes here');
  expect(p.extra).toEqual({ name: 'Kitchen' });
});

test('remove: an unsynced task is gone, a synced one is marked deleted', async () => {
  const { store, records } = await setup();
  const a = await records.create('tasks', 'task', 'A', { title: 'A' });
  const b = await records.create('tasks', 'task', 'B', { title: 'B' });
  const rb = (await store.getAll()).find((r) => r.path === 'tasks/b.md')!;
  await store.put({ ...rb, driveItemId: 'drive-1' });
  await records.remove(a);
  await records.remove(b);
  const all = await store.getAll();
  expect(all.map((r) => [r.path, r.deleted])).toEqual([['tasks/b.md', true]]);
});
