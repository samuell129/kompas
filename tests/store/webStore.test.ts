import 'fake-indexeddb/auto';
import { createWebStore } from '../../src/store/store.web';
import { runStoreContract } from './storeContract';

let n = 0;
runStoreContract('web (IndexedDB)', async () => createWebStore(`kompas-test-${n++}`));
