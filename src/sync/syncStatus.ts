import { useEffect, useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';
import type { Store } from '../store/types';
import { parseNote } from '../model/note';
import { getAuth } from '../auth';
import { createHttpGraphClient } from '../graph/httpGraphClient';
import { runSync, type SyncResult } from './syncEngine';
import { useNotesDeviceTag, useNotesStore } from '../notes/NotesContext';

export interface SyncStatusState {
  status: SyncResult['status'] | 'syncing' | 'idle';
  lastSync: string | null;
  conflicts: number;
  syncNow(): Promise<void>;
}

// Tiny zustand-style store (no dependency): hook + getState/setState/subscribe.
let state: SyncStatusState = { status: 'idle', lastSync: null, conflicts: 0, syncNow: async () => undefined };
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
const getState = () => state;
const setState = (patch: Partial<SyncStatusState>) => {
  state = { ...state, ...patch };
  [...listeners].forEach((l) => l());
};

export const useSyncStatus = Object.assign(
  function useSyncStatus(): SyncStatusState {
    return useSyncExternalStore(subscribe, getState, getState);
  },
  { getState, setState, subscribe },
);

/** Number of live (non-deleted) records whose frontmatter has `conflictOf`. */
export async function countConflicts(store: Store): Promise<number> {
  const all = await store.getAll();
  return all.filter((r) => !r.deleted && parseNote(r.content).extra.conflictOf != null).length;
}

export const DEBOUNCE_MS = 3000;
export const INTERVAL_MS = 60_000;

/**
 * Framework-free scheduler: one sync at a time; a request during a sync runs exactly once more
 * afterwards. Syncs on start, 3 s after the last store change, and every 60 s.
 */
export function createSyncScheduler(deps: { store: Store; sync: () => Promise<SyncResult> }) {
  let running = false;
  let pending = false;
  let started = false;
  let debounce: ReturnType<typeof setTimeout> | null = null;
  let interval: ReturnType<typeof setInterval> | null = null;
  let unsub: (() => void) | null = null;

  const refreshConflicts = async () => {
    try {
      const n = await countConflicts(deps.store);
      if (started) setState({ conflicts: n });
    } catch {
      /* keep the previous count */
    }
  };

  async function loop() {
    running = true;
    try {
      do {
        pending = false;
        setState({ status: 'syncing' });
        let res: SyncResult;
        try {
          res = await deps.sync();
        } catch (e) {
          res = { status: 'error', conflicts: 0, message: e instanceof Error ? e.message : String(e) };
        }
        setState({ status: res.status, ...(res.status === 'ok' ? { lastSync: new Date().toISOString() } : {}) });
        await refreshConflicts();
      } while (pending && started);
    } finally {
      running = false;
    }
  }

  function request(): Promise<void> {
    if (running) {
      pending = true;
      return Promise.resolve();
    }
    return loop();
  }

  return {
    request,
    // Resolves when the sync that was running or started by this call has finished.
    async syncNow(): Promise<void> {
      await request();
    },
    start() {
      if (started) return;
      started = true;
      setState({ syncNow: () => request() });
      unsub = deps.store.subscribe(() => {
        refreshConflicts();
        if (debounce) clearTimeout(debounce);
        debounce = setTimeout(() => {
          debounce = null;
          request();
        }, DEBOUNCE_MS);
      });
      interval = setInterval(() => {
        request();
      }, INTERVAL_MS);
      refreshConflicts();
      request();
    },
    stop() {
      started = false;
      pending = false;
      unsub?.();
      unsub = null;
      if (debounce) clearTimeout(debounce);
      debounce = null;
      if (interval) clearInterval(interval);
      interval = null;
      setState({ syncNow: async () => undefined });
    },
  };
}

/** Mount once inside NotesProvider (needs the SAME store object the notes service uses). */
export function useSyncScheduler(): void {
  const store = useNotesStore();
  const deviceTag = useNotesDeviceTag();
  useEffect(() => {
    const auth = getAuth();
    const graph = createHttpGraphClient((force) => auth.getAccessToken(force));
    const scheduler = createSyncScheduler({
      store,
      sync: async () => {
        if (!(await auth.isSignedIn())) return { status: 'signed-out', conflicts: 0 };
        return runSync({ store, graph, deviceTag });
      },
    });
    scheduler.start();
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') scheduler.request();
    });
    const onVis = () => {
      if (document.visibilityState === 'visible') scheduler.request();
    };
    const web = Platform.OS === 'web' && typeof document !== 'undefined';
    if (web) document.addEventListener('visibilitychange', onVis);
    return () => {
      sub.remove();
      if (web) document.removeEventListener('visibilitychange', onVis);
      scheduler.stop();
    };
  }, [store, deviceTag]);
}
