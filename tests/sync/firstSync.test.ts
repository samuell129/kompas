// The first sync of a new device: many files at once, without redrawing the app for each.
import { createFakeGraph } from '../../src/graph/fakeGraph';
import { newFile } from '../../src/model/newFile';
import { createMemoryStore } from '../../src/store';
import { runSync } from '../../src/sync/syncEngine';

const soon = () => new Promise((r) => setTimeout(r, 350));

async function drive(n: number) {
  const graph = createFakeGraph();
  for (let i = 0; i < n; i++) await graph.uploadNew(`notes/n${i}.md`, `text ${i}`);
  let now = 0;
  let most = 0;
  const download = graph.download;
  graph.download = async (id) => {
    most = Math.max(most, ++now);
    await new Promise((r) => setTimeout(r, 2));
    now--;
    return download(id);
  };
  return { graph, most: () => most };
}

test('downloads a few at a time, and tells the app a few times instead of once a file', async () => {
  const { graph, most } = await drive(60);
  const store = createMemoryStore();
  const told = jest.fn();
  store.subscribe(told);
  expect(await runSync({ store, graph, deviceTag: 'd' })).toMatchObject({ status: 'ok' });
  const all = await store.getAll();
  expect(all.map((r) => [r.path, r.content]).sort()).toEqual(Array.from({ length: 60 }, (_, i) => [`notes/n${i}.md`, `text ${i}`]).sort());
  expect(most()).toBe(5);
  await soon();
  expect(told.mock.calls.length).toBeGreaterThan(0);
  expect(told.mock.calls.length).toBeLessThan(15);
});

test('a download that fails stops the pull and still tells about the files before it; the next sync gets the rest', async () => {
  const { graph } = await drive(40);
  const store = createMemoryStore();
  const told = jest.fn();
  store.subscribe(told);
  const good = graph.download;
  graph.download = (id) => (id === 'item-30' ? Promise.reject(new Error('busy')) : good(id));
  expect(await runSync({ store, graph, deviceTag: 'd' })).toMatchObject({ status: 'error', message: 'busy' });
  expect(await store.getAll()).toHaveLength(29);
  expect(await store.getMeta('deltaLink')).toBeNull();
  await soon();
  expect(told).toHaveBeenCalled();
  graph.download = good;
  expect(await runSync({ store, graph, deviceTag: 'd' })).toMatchObject({ status: 'ok' });
  expect(await store.getAll()).toHaveLength(40);
});

test('what the app saves itself during a big sync is told at once, together with the files so far', async () => {
  const store = createMemoryStore();
  const told = jest.fn();
  const file = newFile('notes/a.md', 'a');
  await store.put(file, true);
  store.subscribe(told);
  await store.put(file, true);
  expect(told).not.toHaveBeenCalled();
  await store.put(file);
  expect(told).toHaveBeenCalledTimes(1);
  await soon();
  expect(told).toHaveBeenCalledTimes(1);
});
