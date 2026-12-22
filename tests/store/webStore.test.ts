import 'fake-indexeddb/auto';
import { createWebStore } from '../../src/store/store.web';
import { createRecordService } from '../../src/records/records';
import { rec, runStoreContract } from './storeContract';

let n = 0;
runStoreContract('web (IndexedDB)', async () => createWebStore(`kompas-test-${n++}`));

describe('web store across tabs', () => {
  it('a write in one tab fires subscribers of another store on the same database', async () => {
    const name = `kompas-bc-${n++}`;
    const a = createWebStore(name);
    const b = createWebStore(name);
    const heard = jest.fn();
    b.subscribe(heard);
    await a.put({
      localId: 'x',
      driveItemId: null,
      path: 'notes/x.md',
      content: 'x',
      baseContent: null,
      remoteETag: null,
      remoteCTag: null,
      dirty: true,
      pendingRename: null,
      deleted: false,
    });
    await new Promise((r) => setTimeout(r, 50));
    expect(heard).toHaveBeenCalled();
  });
});

describe('web store keeps the files in memory', () => {
  const reads = () => jest.spyOn(IDBObjectStore.prototype, 'getAll');
  const pause = () => new Promise((r) => setTimeout(r, 50));
  afterEach(() => jest.restoreAllMocks());

  it('reads the whole database once, also when many ask at the same time', async () => {
    const s = createWebStore(`kompas-mem-${n++}`);
    await s.put(rec());
    const spy = reads();
    const all = await Promise.all([s.getAll(), s.getAll(), s.getAll()]);
    await s.put(rec({ content: 'two' }));
    expect(all.map((x) => x.length)).toEqual([1, 1, 1]);
    expect((await s.getAll())[0].content).toBe('two');
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('a write while the first read runs is not lost', async () => {
    const name = `kompas-mem-${n++}`;
    await createWebStore(name).put(rec({ content: 'old' }));
    const s = createWebStore(name);
    const first = s.getAll();
    await Promise.all([s.put(rec({ content: 'new' })), s.put(rec({ localId: 'L2' })), first]);
    expect((await s.getAll()).map((r) => [r.localId, r.content])).toEqual([
      ['L1', 'new'],
      ['L2', 'hello'],
    ]);
  });

  it('changing a record it handed out changes nothing in the store', async () => {
    const s = createWebStore(`kompas-mem-${n++}`);
    const mine = rec();
    await s.put(mine);
    mine.content = 'edited after put';
    (await s.getAll())[0].content = 'edited after read';
    expect((await s.getAll())[0].content).toBe('hello');
  });

  it("another tab's writes and removals arrive, already there when subscribers hear of them", async () => {
    const name = `kompas-mem-${n++}`;
    const a = createWebStore(name);
    const b = createWebStore(name);
    await b.getAll();
    const heard: string[][] = [];
    b.subscribe(() => void b.getAll().then((all) => heard.push(all.map((r) => r.content))));
    await a.put(rec({ content: 'from a' }));
    await pause();
    expect(heard).toEqual([['from a']]);
    await a.remove('L1');
    await pause();
    expect(heard[1]).toEqual([]);
  });

  it("an older version's message (without a file id) makes it read everything again", async () => {
    const name = `kompas-mem-${n++}`;
    const b = createWebStore(name);
    await b.getAll();
    const a = createWebStore(name);
    await a.put(rec());
    await pause();
    const spy = reads();
    const ch = new BroadcastChannel(`kompas:${name}`);
    ch.postMessage('changed');
    await pause();
    ch.close();
    expect((await b.getAll()).length).toBe(1);
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('two tabs changing one record right after each other keep both changes', async () => {
    const name = `kompas-mem-${n++}`;
    const a = createRecordService(createWebStore(name));
    const id = await a.create('tasks', 'task', 'Both', { title: 'Both' });
    const store = createWebStore(name);
    await store.getAll();
    const b = createRecordService(store);
    await a.update(id, (f) => ({ ...f, due: '2026-12-30' }));
    await b.update(id, (f) => ({ ...f, priority: 'high' })); // before the message from a can arrive
    expect((await store.getAll())[0].content).toMatch(/due: 2026-12-30[\s\S]*priority: high/);
  });
});

describe('web store after the browser drops the database', () => {
  afterEach(() => jest.restoreAllMocks());
  const connections = async (name: string) => {
    const db = await new Promise<IDBDatabase>((res) => {
      const o = indexedDB.open(name);
      o.onsuccess = () => res(o.result);
    });
    return (db as unknown as { _rawDatabase: { connections: IDBDatabase[] } })._rawDatabase.connections;
  };

  it('a closed connection is opened again, and the save goes through', async () => {
    const name = `kompas-lost-${n++}`;
    const s = createWebStore(name);
    await s.put(rec({ content: 'one' }));
    for (const c of [...(await connections(name))]) c.close();
    await s.put(rec({ content: 'two' }));
    expect((await s.get('L1'))!.content).toBe('two');
    expect((await createWebStore(name).get('L1'))!.content).toBe('two');
  });

  it('Safari’s "connection lost" is tried once more', async () => {
    const s = createWebStore(`kompas-lost-${n++}`);
    await s.put(rec({ content: 'one' }));
    jest.spyOn(IDBDatabase.prototype, 'transaction').mockImplementationOnce(() => {
      throw new DOMException('Connection to Indexed Database server lost. Refresh the page to try again', 'UnknownError');
    });
    await s.put(rec({ content: 'two' }));
    expect((await s.get('L1'))!.content).toBe('two');
  });

  it('any other failure is still told', async () => {
    const s = createWebStore(`kompas-lost-${n++}`);
    await s.put(rec());
    jest.spyOn(IDBDatabase.prototype, 'transaction').mockImplementation(() => {
      throw new DOMException('disk full', 'QuotaExceededError');
    });
    await expect(s.put(rec({ content: 'two' }))).rejects.toThrow('disk full');
  });
});
