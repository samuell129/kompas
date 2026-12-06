import { openStore } from './store'; // Metro picks store.native.ts or store.web.ts
import type { Store } from './types';

export type { Store, MetaKey } from './types';
export { createMemoryStore } from './memoryStore';

let instance: Promise<Store> | null = null;

export function getStore(): Promise<Store> {
  if (!instance) {
    instance = openStore().catch((e) => {
      instance = null;
      throw e;
    });
  }
  return instance;
}
