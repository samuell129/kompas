import { createMemoryStore } from '../../src/store';
import { createSyncScheduler, useSyncStatus } from '../../src/sync/syncStatus';
import type { SyncResult } from '../../src/sync/syncEngine';
import type { FileRecord } from '../../src/model/types';

const rec = (localId: string, content = 'x'): FileRecord => ({
  localId, driveItemId: null, path: `notes/${localId}.md`, content, baseContent: null,
  remoteETag: null, remoteCTag: null, dirty: true, pendingRename: null, deleted: false,
});

const OK: SyncResult = { status: 'ok', conflicts: 0 };

function setup(sync: () => Promise<SyncResult> = async () => OK) {
  const store = createMemoryStore();
  const run = jest.fn(sync);
  const s = createSyncScheduler({ store, sync: run });
  return { store, run, s };
}

const flush = async () => {
  for (let i = 0; i < 40; i++) await Promise.resolve();
};

beforeEach(() => {
  jest.useFakeTimers();
  useSyncStatus.setState({ status: 'idle', lastSync: null, conflicts: 0 });
});
afterEach(() => jest.useRealTimers());

describe('sync scheduler', () => {
  it('syncs once on start', async () => {
    const { run, s } = setup();
    s.start();
    await flush();
    expect(run).toHaveBeenCalledTimes(1);
    expect(useSyncStatus.getState().status).toBe('ok');
    expect(useSyncStatus.getState().lastSync).not.toBeNull();
    s.stop();
  });

  it('says it is saving only when something here waits to be sent', async () => {
    const seen: boolean[] = [];
    const slow = async () => {
      await flush();
      seen.push(useSyncStatus.getState().saving);
      return OK;
    };
    const { store, s } = setup(slow);
    s.start();
    await flush();
    await flush();
    await store.put(rec('a'));
    s.request();
    await flush();
    await flush();
    expect(seen).toEqual([false, true]);
    expect(useSyncStatus.getState().saving).toBe(false);
    s.stop();
  });

  it('store change triggers one sync after 3s (debounced)', async () => {
    const { store, run, s } = setup();
    s.start();
    await flush();
    run.mockClear();
    await store.put(rec('a'));
    await flush();
    jest.advanceTimersByTime(2000);
    await store.put(rec('b')); // restarts the 3s wait
    await flush();
    jest.advanceTimersByTime(2000);
    await flush();
    expect(run).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1100);
    await flush();
    expect(run).toHaveBeenCalledTimes(1);
    s.stop();
  });

  it('two triggers during a running sync cause exactly one follow-up sync', async () => {
    let release!: () => void;
    let first = true;
    const { run, s } = setup(() => {
      if (!first) return Promise.resolve(OK);
      first = false;
      return new Promise<SyncResult>((r) => {
        release = () => r(OK);
      });
    });
    s.start();
    await flush();
    expect(run).toHaveBeenCalledTimes(1);
    s.request();
    s.request();
    await flush();
    expect(run).toHaveBeenCalledTimes(1); // still the first, never two at once
    release();
    await flush();
    expect(run).toHaveBeenCalledTimes(2);
    await flush();
    expect(run).toHaveBeenCalledTimes(2);
    s.stop();
  });

  it('interval fires every 60s', async () => {
    const { run, s } = setup();
    s.start();
    await flush();
    run.mockClear();
    jest.advanceTimersByTime(60_000);
    await flush();
    expect(run).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(60_000);
    await flush();
    expect(run).toHaveBeenCalledTimes(2);
    s.stop();
  });

  it('stop cancels timers', async () => {
    const { store, run, s } = setup();
    s.start();
    await flush();
    run.mockClear();
    await store.put(rec('a'));
    await flush();
    s.stop();
    jest.advanceTimersByTime(120_000);
    await flush();
    expect(run).not.toHaveBeenCalled();
  });

  it('conflict count = live records with conflictOf, updated on store change', async () => {
    const { store, s } = setup();
    s.start();
    await flush();
    await store.put(rec('c1', '---\nid: C1\ntype: note\ncreated: x\nconflictOf: O1\n---\nbody'));
    await store.put({ ...rec('c2', '---\nid: C2\ntype: note\ncreated: x\nconflictOf: O1\n---\nbody'), deleted: true });
    await flush();
    expect(useSyncStatus.getState().conflicts).toBe(1);
    s.stop();
  });

  it('a throwing sync becomes status error and the next run still works', async () => {
    let n = 0;
    const { run, s } = setup(async () => {
      if (n++ === 0) throw new Error('boom');
      return OK;
    });
    s.start();
    await flush();
    expect(useSyncStatus.getState().status).toBe('error');
    s.request();
    await flush();
    expect(run).toHaveBeenCalledTimes(2);
    expect(useSyncStatus.getState().status).toBe('ok');
    s.stop();
  });
});

describe('sync scheduler (calm)', () => {
  it('a store change that leaves everything clean starts no sync', async () => {
    const { store, run, s } = setup();
    s.start();
    await flush();
    run.mockClear();
    await store.put({ ...rec('a'), dirty: false });
    await flush();
    jest.advanceTimersByTime(5000);
    await flush();
    expect(run).not.toHaveBeenCalled();
    s.stop();
  });

  it('syncNow during a running sync resolves only after the follow-up sync', async () => {
    let release!: () => void;
    let first = true;
    const { run, s } = setup(() => {
      if (!first) return Promise.resolve(OK);
      first = false;
      return new Promise<SyncResult>((r) => {
        release = () => r(OK);
      });
    });
    s.start();
    await flush();
    let done = false;
    s.syncNow().then(() => {
      done = true;
    });
    await flush();
    expect(done).toBe(false);
    release();
    await flush();
    expect(run).toHaveBeenCalledTimes(2);
    expect(done).toBe(true);
    s.stop();
  });

  it('interval and debounce are skipped while the app is not active', async () => {
    const store = createMemoryStore();
    const run = jest.fn(async () => OK);
    let active = true;
    const s = createSyncScheduler({ store, sync: run, isActive: () => active });
    s.start();
    await flush();
    run.mockClear();
    active = false;
    await store.put(rec('a'));
    await flush();
    jest.advanceTimersByTime(120_000);
    await flush();
    expect(run).not.toHaveBeenCalled();
    active = true;
    jest.advanceTimersByTime(60_000);
    await flush();
    expect(run).toHaveBeenCalledTimes(1);
    s.stop();
  });
});
