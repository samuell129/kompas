import { Platform } from 'react-native';
import type { Store } from './types';

interface WebLocks {
  request<T>(name: string, cb: () => Promise<T>): Promise<T>;
}

/** navigator.locks on the web (shared by every tab/window of this origin); undefined elsewhere. */
export function webLocks(): WebLocks | undefined {
  if (Platform.OS !== 'web') return undefined; // native (and Node, which has its own navigator.locks)
  const nav = (globalThis as { navigator?: { locks?: WebLocks } }).navigator;
  return nav?.locks && typeof nav.locks.request === 'function' ? nav.locks : undefined;
}

const chains = new WeakMap<Store, Promise<unknown>>();

/**
 * Runs fn after every earlier fn locked on the same store has settled (one promise chain per
 * store). Every read-modify-write of a record (UI and sync engine) runs inside this lock.
 * On the web it also holds the 'kompas-store' Web Lock, so other windows/tabs sharing the same
 * IndexedDB are excluded too. Never call it re-entrantly from inside fn, and never hold it
 * across a network call.
 */
export function withStoreLock<T>(store: Store, fn: () => Promise<T>): Promise<T> {
  const prev = chains.get(store) ?? Promise.resolve();
  const run = prev.then(() => {
    const locks = webLocks();
    return locks ? locks.request('kompas-store', fn) : fn();
  });
  chains.set(store, run.catch(() => undefined)); // a throw does not block later callers
  return run;
}
