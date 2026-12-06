import type { FileRecord } from '../../src/model/types';
import type { Store } from '../../src/store/types';

export function rec(over: Partial<FileRecord> = {}): FileRecord {
  return {
    localId: 'L1',
    driveItemId: null,
    path: 'notes/a.md',
    content: 'hello',
    baseContent: null,
    remoteETag: null,
    remoteCTag: null,
    dirty: false,
    pendingRename: null,
    deleted: false,
    ...over,
  };
}

export function runStoreContract(name: string, makeStore: () => Promise<Store>) {
  describe(`${name} store contract`, () => {
    let store: Store;
    beforeEach(async () => {
      store = await makeStore();
    });

    it('put/get round-trips and getAll includes deleted', async () => {
      const r = rec({ dirty: true, deleted: true, pendingRename: 'notes/b.md', baseContent: 'x', remoteETag: 'e', remoteCTag: 'c' });
      await store.put(r);
      expect(await store.get('L1')).toEqual(r);
      expect(await store.get('nope')).toBeNull();
      expect(await store.getAll()).toEqual([r]);
    });

    it('put overwrites an existing record', async () => {
      await store.put(rec());
      await store.put(rec({ content: 'changed' }));
      expect((await store.getAll()).length).toBe(1);
      expect((await store.get('L1'))!.content).toBe('changed');
    });

    it('getByDriveId finds the record', async () => {
      await store.put(rec({ driveItemId: 'D1' }));
      await store.put(rec({ localId: 'L2', driveItemId: null }));
      expect((await store.getByDriveId('D1'))!.localId).toBe('L1');
      expect(await store.getByDriveId('D2')).toBeNull();
    });

    it('remove deletes the record', async () => {
      await store.put(rec());
      await store.remove('L1');
      expect(await store.get('L1')).toBeNull();
      expect(await store.getAll()).toEqual([]);
    });

    it('meta round-trips', async () => {
      expect(await store.getMeta('deltaLink')).toBeNull();
      await store.setMeta('deltaLink', 'abc');
      await store.setMeta('deviceTag', 'dev');
      expect(await store.getMeta('deltaLink')).toBe('abc');
      expect(await store.getMeta('deviceTag')).toBe('dev');
      await store.setMeta('deltaLink', null);
      expect(await store.getMeta('deltaLink')).toBeNull();
    });

    it('subscribe fires once per put/remove and stops after unsubscribe', async () => {
      const fn = jest.fn();
      const off = store.subscribe(fn);
      await store.put(rec());
      expect(fn).toHaveBeenCalledTimes(1);
      await store.remove('L1');
      expect(fn).toHaveBeenCalledTimes(2);
      off();
      await store.put(rec());
      expect(fn).toHaveBeenCalledTimes(2);
    });
  });
}
