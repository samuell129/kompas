import 'fake-indexeddb/auto';
import { createWebStore } from '../../src/store/store.web';
import { runStoreContract } from './storeContract';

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
      localId: 'x', driveItemId: null, path: 'notes/x.md', content: 'x', baseContent: null,
      remoteETag: null, remoteCTag: null, dirty: true, pendingRename: null, deleted: false,
    });
    await new Promise((r) => setTimeout(r, 50));
    expect(heard).toHaveBeenCalled();
  });
});
