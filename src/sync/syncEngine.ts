import type { Store } from '../store/types';
import { Offline } from '../graph/GraphClient';
import type { GraphClient } from '../graph/GraphClient';
import { Unauthorized } from '../auth/types';
import type { Ctx } from './syncUtil';
import { webLocks } from '../store/lock';
import { pull } from './syncPull';
import { push } from './syncPush';

export interface SyncResult {
  status: 'ok' | 'offline' | 'signed-out' | 'error';
  conflicts: number;
  message?: string;
}

// Rules: the UI writes the same store while we work. Every "re-read, decide, write" step runs in
// withStoreLock (shared with notesService) and never spans a Graph call, so a UI edit is never
// overwritten. Every store write is one whole record, so an error between writes leaves a state
// the next run can resume from. Errors in one record are remembered and the others still sync.

const running = new WeakMap<Store, Promise<SyncResult>>();

export function runSync(deps: {
  store: Store;
  graph: GraphClient;
  deviceTag: string;
  now?: () => Date;
}): Promise<SyncResult> {
  const inFlight = running.get(deps.store);
  if (inFlight) return inFlight; // one run per store at a time
  // On the web, other windows/tabs share the IndexedDB store: one sync at a time across all of
  // them (a second one waits and then runs; its delta is cheap).
  const locks = webLocks();
  const p = (locks ? locks.request('kompas-sync', () => run(deps)) : run(deps)).finally(() =>
    running.delete(deps.store),
  );
  running.set(deps.store, p);
  return p;
}

async function run(deps: { store: Store; graph: GraphClient; deviceTag: string; now?: () => Date }) {
  const ctx: Ctx = {
    ...deps,
    now: deps.now ?? (() => new Date()),
    conflicts: 0,
    queue: [],
    requeued: new Set(),
    firstError: null,
  };
  try {
    await pull(ctx);
    await push(ctx);
    if (ctx.firstError !== null) {
      return { status: 'error', conflicts: ctx.conflicts, message: ctx.firstError } as SyncResult;
    }
    return { status: 'ok', conflicts: ctx.conflicts } as SyncResult;
  } catch (e) {
    if (e instanceof Offline) return { status: 'offline', conflicts: ctx.conflicts } as SyncResult;
    if (e instanceof Unauthorized) return { status: 'signed-out', conflicts: ctx.conflicts } as SyncResult;
    const message = e instanceof Error ? e.message : String(e);
    return { status: 'error', conflicts: ctx.conflicts, message } as SyncResult;
  }
}
