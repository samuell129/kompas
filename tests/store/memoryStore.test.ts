import { createMemoryStore } from '../../src/store/memoryStore';
import { runStoreContract } from './storeContract';

runStoreContract('memory', async () => createMemoryStore());
