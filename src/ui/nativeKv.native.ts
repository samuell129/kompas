// On the phone: expo-sqlite's key-value store (expo-sqlite is in Expo Go), so what is kept here
// outlives closing the app. Null when it can't be used (then deviceStorage keeps things in memory).
import Storage from 'expo-sqlite/kv-store';
import type { Kv } from './nativeKv';

export type { Kv } from './nativeKv';

let kv: Kv | null | undefined;

export function nativeKv(): Kv | null {
  if (kv !== undefined) return kv;
  try {
    Storage.getItemSync('kompas.probe'); // throws when the native module is not there
    kv = {
      getItem: (key) => Storage.getItemSync(key),
      setItem: (key, value) => Storage.setItemSync(key, value),
      removeItem: (key) => void Storage.removeItemSync(key),
    };
  } catch {
    kv = null;
  }
  return kv;
}
