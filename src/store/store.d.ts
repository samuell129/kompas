// Type shim: at runtime Metro/Jest resolve './store' to store.native.ts or store.web.ts.
import type { Store } from './types';
export function openStore(): Promise<Store>;
