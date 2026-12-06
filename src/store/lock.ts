import type { Store } from './types';

const chains = new WeakMap<Store, Promise<unknown>>();

/**
 * Runs fn after every earlier fn locked on the same store has settled (one promise chain per
 * store). Every read-modify-write of a record (UI and sync engine) runs inside this lock.
 * Never call it re-entrantly from inside fn, and never hold it across a network call.
 */
export function withStoreLock<T>(store: Store, fn: () => Promise<T>): Promise<T> {
  const prev = chains.get(store) ?? Promise.resolve();
  const run = prev.then(fn);
  chains.set(store, run.catch(() => undefined)); // a throw does not block later callers
  return run;
}
