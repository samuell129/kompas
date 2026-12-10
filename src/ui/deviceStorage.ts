// Small things remembered on this device only, never in the synced files (a running focus timer,
// folded cards): localStorage on the web, expo-sqlite's key-value store on the phone, and memory
// when neither can be used.
import { Platform } from 'react-native';
import { nativeKv } from './nativeKv';

const memory = new Map<string, string>();
const onWeb = () => Platform.OS === 'web' && typeof localStorage !== 'undefined';

export const deviceStorage = {
  get(key: string): string | null {
    try {
      if (onWeb()) return localStorage.getItem(key);
      const kv = nativeKv();
      if (kv) return kv.getItem(key);
    } catch {
      // unreadable: what memory has
    }
    return memory.get(key) ?? null;
  },
  /** null removes the key. */
  set(key: string, value: string | null) {
    if (value === null) memory.delete(key);
    else memory.set(key, value);
    try {
      const store = onWeb() ? localStorage : nativeKv();
      if (!store) return;
      if (value === null) store.removeItem(key);
      else store.setItem(key, value);
    } catch {
      // full or unavailable: kept in memory for this run
    }
  },
};
