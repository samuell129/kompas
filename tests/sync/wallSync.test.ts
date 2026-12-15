// Background pictures travel between devices as walls/<id>.md through the normal sync.
import { createMemoryStore } from '../../src/store';
import { createFakeGraph, type FakeGraph } from '../../src/graph/fakeGraph';
import { Offline, type GraphClient } from '../../src/graph/GraphClient';
import { runSync } from '../../src/sync/syncEngine';
import { addWall, listWalls, removeWall } from '../../src/ui/wallGallery';

const PC = 'data:image/jpeg;base64,UEM=';
const PHONE = 'data:image/jpeg;base64,UEhPTkU=';

function device(graph: FakeGraph, tag: string) {
  const store = createMemoryStore();
  return {
    store,
    sync: (g: GraphClient = graph) => runSync({ store, graph: g, deviceTag: tag }),
    walls: async () => listWalls(await store.getAll()),
  };
}

const offline: GraphClient = new Proxy({} as GraphClient, {
  get: () => async () => {
    throw new Offline();
  },
});

test('a picture added on the PC shows up on the phone; removing it on the phone removes it on the PC', async () => {
  const graph = createFakeGraph();
  const pc = device(graph, 'pc');
  const phone = device(graph, 'phone');
  const id = await addWall(pc.store, PC);
  expect((await pc.sync()).status).toBe('ok');
  expect((await phone.sync()).status).toBe('ok');
  expect(await phone.walls()).toEqual([expect.objectContaining({ id, uri: PC })]);

  await removeWall(phone.store, id);
  expect((await phone.sync()).status).toBe('ok');
  expect((await pc.sync()).status).toBe('ok');
  expect(await pc.walls()).toEqual([]);
  expect(await phone.walls()).toEqual([]);
});

test('added offline, it waits and uploads on the next sync', async () => {
  const graph = createFakeGraph();
  const pc = device(graph, 'pc');
  const phone = device(graph, 'phone');
  await addWall(pc.store, PC);
  expect((await pc.sync(offline)).status).toBe('offline');
  expect(await pc.walls()).toHaveLength(1);
  await pc.sync();
  await phone.sync();
  expect(await phone.walls()).toHaveLength(1);
});

test('two devices adding at the same time keep both pictures, with no conflict copies', async () => {
  const graph = createFakeGraph();
  const pc = device(graph, 'pc');
  const phone = device(graph, 'phone');
  await addWall(pc.store, PC);
  await addWall(phone.store, PHONE);
  const a = await pc.sync();
  const b = await phone.sync();
  await pc.sync();
  expect([a.conflicts, b.conflicts]).toEqual([0, 0]);
  expect((await pc.walls()).map((w) => w.uri).sort()).toEqual([PC, PHONE].sort());
  expect((await phone.walls()).map((w) => w.uri).sort()).toEqual([PC, PHONE].sort());
});
