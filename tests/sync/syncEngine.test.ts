import { createMemoryStore, type Store } from '../../src/store';
import { createFakeGraph, type FakeGraph } from '../../src/graph/fakeGraph';
import { Offline, type GraphClient, type RemoteItem } from '../../src/graph/GraphClient';
import { Unauthorized } from '../../src/auth/types';
import { createNotesService } from '../../src/notes/notesService';
import { makeConflictCopy } from '../../src/sync/decide';
import { parseNote } from '../../src/model/note';
import { runSync } from '../../src/sync/syncEngine';
import type { FileRecord } from '../../src/model/types';

const T0 = new Date(2026, 11, 6, 14, 32, 0);

type Hooks = { [K in keyof GraphClient]?: (args: any[], result: any) => unknown };
const METHODS: (keyof GraphClient)[] = [
  'delta', 'download', 'getItem', 'getByPath', 'uploadNew', 'uploadExisting', 'rename', 'remove',
];

// Wraps a graph; each hook runs after the real call succeeded and before the engine sees the result.
function wrap(g: GraphClient, hooks: Hooks): GraphClient {
  const out: any = {};
  for (const m of METHODS) {
    out[m] = async (...args: any[]) => {
      const res = await (g[m] as any)(...args);
      const h = hooks[m];
      if (h) {
        const replaced = await h(args, res);
        if (replaced !== undefined) return replaced;
      }
      return res;
    };
  }
  return out as GraphClient;
}

function device(graph: FakeGraph, tag: string) {
  const store = createMemoryStore();
  let t = T0.getTime();
  const now = () => new Date(t);
  const svc = createNotesService(store, tag, now);
  return {
    store,
    svc,
    tag,
    now,
    advance: (ms: number) => (t += ms),
    sync: (g: GraphClient = graph) => runSync({ store, graph: g, deviceTag: tag, now }),
  };
}

const live = async (s: Store) => (await s.getAll()).filter((r) => !r.deleted);
const one = async (s: Store) => {
  const rs = await live(s);
  expect(rs).toHaveLength(1);
  return rs[0];
};
async function remote(g: GraphClient): Promise<{ item: RemoteItem; content: string }[]> {
  const { items } = await g.delta(null);
  return Promise.all(items.map(async (item) => ({ item, content: await g.download(item.id) })));
}
const body = (r: FileRecord) => parseNote(r.content).body;

function setup() {
  const graph = createFakeGraph();
  return { graph, A: device(graph, 'pc'), B: device(graph, 'iphone') };
}

// A note at notes/groceries.md that both devices have in sync.
async function shared() {
  const s = setup();
  const n = await s.A.svc.createNote();
  await s.A.svc.saveBody(n.localId, '# Groceries');
  await s.A.svc.applyTitleRename(n.localId);
  expect((await s.A.store.get(n.localId))!.path).toBe('notes/groceries.md');
  await s.A.sync();
  await s.B.sync();
  const b = await one(s.B.store);
  return { ...s, aId: n.localId, bId: b.localId };
}

describe('runSync (brief)', () => {
  it('idea created on A appears on B after A syncs then B syncs', async () => {
    const { A, B } = setup();
    await A.svc.createIdea('buy milk');
    expect(await A.sync()).toEqual({ status: 'ok', conflicts: 0 });
    expect(await B.sync()).toEqual({ status: 'ok', conflicts: 0 });
    const b = await one(B.store);
    expect(b.path).toBe('inbox/2026-12-06-143200-pc.md');
    expect(body(b)).toBe('buy milk');
    expect(b).toMatchObject({ dirty: false, deleted: false, pendingRename: null });
    expect(b.baseContent).toBe(b.content);
    const a = await one(A.store);
    expect(a.driveItemId).toBe(b.driveItemId);
    expect(a.dirty).toBe(false);
  });

  it("edit on A, sync, B syncs: B has A's text", async () => {
    const { A, B, aId, bId } = await shared();
    await A.svc.saveBody(aId, '# Groceries\nmilk');
    await A.sync();
    await B.sync();
    const b = (await B.store.get(bId))!;
    expect(body(b)).toBe('# Groceries\nmilk');
    expect(b.dirty).toBe(false);
  });

  it('both edit before syncing: B ends with original + conflict copy, both uploaded, no text lost', async () => {
    const { graph, A, B, aId, bId } = await shared();
    await A.svc.saveBody(aId, '# Groceries\nfrom A');
    await B.svc.saveBody(bId, '# Groceries\nfrom B');
    expect((await A.sync()).conflicts).toBe(0);
    const res = await B.sync();
    expect(res).toEqual({ status: 'ok', conflicts: 1 });
    const bs = await live(B.store);
    expect(bs).toHaveLength(2);
    const orig = bs.find((r) => r.localId === bId)!;
    expect(orig.path).toBe('notes/groceries.md');
    expect(body(orig)).toBe('# Groceries\nfrom A');
    expect(orig.dirty).toBe(false);
    const copy = bs.find((r) => r.localId !== bId)!;
    expect(copy.path).toBe('notes/groceries (conflict iphone 2026-12-06 1432).md');
    expect(body(copy)).toBe('# Groceries\nfrom B');
    expect(copy.dirty).toBe(false);
    expect(copy.driveItemId).toBeTruthy();
    const rem = await remote(graph);
    expect(rem.map((x) => body({ content: x.content } as FileRecord)).sort()).toEqual([
      '# Groceries\nfrom A',
      '# Groceries\nfrom B',
    ]);
    await A.sync();
    expect((await live(A.store)).map(body).sort()).toEqual(['# Groceries\nfrom A', '# Groceries\nfrom B']);
  });

  async function renameSetup() {
    const s = setup();
    const n = await s.A.svc.createNote(); // notes/untitled.md
    await s.A.svc.saveBody(n.localId, '# Shopping');
    await s.A.sync();
    await s.B.sync();
    const b = await one(s.B.store);
    expect(b.path).toBe('notes/untitled.md');
    await s.A.svc.applyTitleRename(n.localId); // pure rename, content unchanged
    expect((await s.A.store.get(n.localId))!.pendingRename).toBe('shopping.md');
    await s.B.svc.saveBody(b.localId, '# Shopping\neggs');
    return s;
  }
  async function expectRenamedWithBText(s: Awaited<ReturnType<typeof renameSetup>>) {
    for (const d of [s.A, s.B]) {
      const r = await one(d.store);
      expect(r.path).toBe('notes/shopping.md');
      expect(body(r)).toBe('# Shopping\neggs');
      expect(r).toMatchObject({ dirty: false, pendingRename: null });
    }
    const rem = await remote(s.graph);
    expect(rem).toHaveLength(1);
    expect(rem[0].item.path).toBe('notes/shopping.md');
    expect(body({ content: rem[0].content } as FileRecord)).toBe('# Shopping\neggs');
  }

  it("A renames (title change) while B edits: after both sync twice, one file at the new name with B's text", async () => {
    const s = await renameSetup();
    for (let i = 0; i < 2; i++) {
      expect((await s.A.sync()).conflicts).toBe(0);
      expect((await s.B.sync()).conflicts).toBe(0);
    }
    await expectRenamedWithBText(s);
  });

  it('rename vs edit, B syncs first: A downloads B text but keeps its pending rename', async () => {
    const s = await renameSetup();
    await s.B.sync();
    await s.A.sync();
    await s.B.sync();
    await s.A.sync();
    await expectRenamedWithBText(s);
  });

  it("A deletes while B edits: the file survives with B's text (A syncs first)", async () => {
    const { graph, A, B, aId, bId } = await shared();
    await A.svc.deleteFile(aId);
    await B.svc.saveBody(bId, '# Groceries\nkeep me');
    await A.sync();
    expect(await live(A.store)).toHaveLength(0);
    const oldId = (await B.store.get(bId))!.driveItemId;
    await B.sync();
    const b = (await B.store.get(bId))!;
    expect(body(b)).toBe('# Groceries\nkeep me');
    expect(b.driveItemId).not.toBe(oldId); // re-uploaded as new
    expect(b.dirty).toBe(false);
    await A.sync();
    expect(body(await one(A.store))).toBe('# Groceries\nkeep me');
    expect(await remote(graph)).toHaveLength(1);
  });

  it("A deletes while B edits: the file survives with B's text (B syncs first)", async () => {
    const { graph, A, B, aId, bId } = await shared();
    await A.svc.deleteFile(aId);
    await B.svc.saveBody(bId, '# Groceries\nkeep me');
    await B.sync();
    await A.sync();
    const a = (await A.store.get(aId))!;
    expect(a.deleted).toBe(false);
    expect(body(a)).toBe('# Groceries\nkeep me');
    expect(a).toMatchObject({ dirty: false, pendingRename: null });
    const rem = await remote(graph);
    expect(rem).toHaveLength(1);
  });

  describe('upload succeeded but state not saved', () => {
    async function crashed(opts: { hideFromDelta: boolean; changeText?: string }) {
      const { graph, A } = setup();
      const idea = await A.svc.createIdea('buy milk');
      await A.sync();
      const r = (await A.store.get(idea.localId))!;
      const uploadedId = r.driveItemId;
      await A.store.put({
        ...r,
        content: opts.changeText ? r.content.replace('buy milk', opts.changeText) : r.content,
        driveItemId: null, remoteETag: null, remoteCTag: null, baseContent: null, dirty: true,
      });
      if (opts.hideFromDelta) await A.store.setMeta('deltaLink', (await graph.delta(null)).deltaLink);
      else await A.store.setMeta('deltaLink', null);
      const getByPath = jest.fn();
      const res = await A.sync(wrap(graph, { getByPath }));
      return { graph, A, res, uploadedId, localId: idea.localId, getByPath };
    }

    it('next sync adopts the existing item, no duplicate', async () => {
      const { graph, A, res, uploadedId, getByPath } = await crashed({ hideFromDelta: true });
      expect(res).toEqual({ status: 'ok', conflicts: 0 });
      expect(getByPath).toHaveBeenCalled();
      const a = await one(A.store);
      expect(a).toMatchObject({ driveItemId: uploadedId, dirty: false });
      expect(a.remoteCTag).toBeTruthy();
      expect(await remote(graph)).toHaveLength(1);
    });

    it('adopts it too when the pull sees the item first (full scan)', async () => {
      const { graph, A, uploadedId } = await crashed({ hideFromDelta: false });
      const a = await one(A.store);
      expect(a).toMatchObject({ driveItemId: uploadedId, dirty: false });
      expect(await remote(graph)).toHaveLength(1);
    });

    it('different content: uploads as -2 and keeps both', async () => {
      const { graph, A, uploadedId } = await crashed({ hideFromDelta: true, changeText: 'buy oat milk' });
      const a = await one(A.store);
      expect(a.path).toBe('inbox/2026-12-06-143200-pc-2.md');
      expect(a.driveItemId).not.toBe(uploadedId);
      expect(a.dirty).toBe(false);
      const rem = await remote(graph);
      expect(rem.map((x) => x.item.path).sort()).toEqual([
        'inbox/2026-12-06-143200-pc-2.md',
        'inbox/2026-12-06-143200-pc.md',
      ]);
      // The next full pull brings the original down as its own record; both texts kept.
      await A.store.setMeta('deltaLink', null);
      await A.sync();
      expect((await live(A.store)).map(body).sort()).toEqual(['buy milk', 'buy oat milk']);
    });
  });

  it('expired delta link: full re-scan, conflicts === 0', async () => {
    const { graph, A, B, bId } = await shared();
    await A.svc.createIdea('second');
    await A.sync();
    await B.sync();
    await B.svc.saveBody(bId, '# Groceries\nlocal edit'); // dirty but remote unchanged: no conflict
    const before = (await B.store.getAll()).length;
    graph.expireDelta();
    const res = await B.sync();
    expect(res).toEqual({ status: 'ok', conflicts: 0 });
    expect((await B.store.getAll()).length).toBe(before);
    expect(await B.store.getMeta('deltaLink')).toBeTruthy();
    expect(await remote(graph)).toHaveLength(2);
  });

  it("Offline thrown: result status 'offline' and the store is unchanged", async () => {
    const { graph, A } = setup();
    await A.svc.createIdea('x');
    const before = JSON.stringify(await A.store.getAll());
    const g = wrap(graph, { delta: () => { throw new Offline(); } });
    expect(await A.sync(g)).toEqual({ status: 'offline', conflicts: 0 });
    expect(JSON.stringify(await A.store.getAll())).toBe(before);
    expect(await A.store.getMeta('deltaLink')).toBeNull();
  });

  it("Unauthorized thrown: status 'signed-out'", async () => {
    const { graph, A } = setup();
    const g = wrap(graph, { delta: () => { throw new Unauthorized(); } });
    expect((await A.sync(g)).status).toBe('signed-out');
  });
});

describe('runSync (engine obligations)', () => {
  it('1. an edit made during an upload survives and stays dirty', async () => {
    const { graph, A, aId } = await shared();
    await A.svc.saveBody(aId, '# Groceries\nv1');
    let done = false;
    const g = wrap(graph, {
      uploadExisting: async () => {
        if (!done) { done = true; await A.svc.saveBody(aId, '# Groceries\nv2'); }
      },
    });
    expect((await A.sync(g)).status).toBe('ok');
    const a = (await A.store.get(aId))!;
    expect(body(a)).toBe('# Groceries\nv2');
    expect(a.dirty).toBe(true);
    expect(body({ content: a.baseContent! } as FileRecord)).toBe('# Groceries\nv1');
    const item = await graph.getItem(a.driveItemId!);
    expect(a.remoteETag).toBe(item.eTag);
    expect(a.remoteCTag).toBe(item.cTag);
    await A.sync();
    expect(body({ content: await graph.download(a.driveItemId!) } as FileRecord)).toBe('# Groceries\nv2');
    expect((await A.store.get(aId))!.dirty).toBe(false);
  });

  it('1. an edit made during uploadNew survives and stays dirty', async () => {
    const { graph, A } = setup();
    const idea = await A.svc.createIdea('v1');
    const g = wrap(graph, { uploadNew: async () => { await A.svc.saveBody(idea.localId, 'v2'); } });
    await A.sync(g);
    const a = (await A.store.get(idea.localId))!;
    expect(body(a)).toBe('v2');
    expect(a.dirty).toBe(true);
    expect(a.driveItemId).toBeTruthy();
    await A.sync();
    expect(body({ content: await graph.download(a.driveItemId!) } as FileRecord)).toBe('v2');
  });

  it('1. a local edit made while a remote change downloads is not overwritten', async () => {
    const { graph, A, B, bId } = await shared();
    await A.svc.saveBody((await one(A.store)).localId, '# Groceries\nremote');
    await A.sync();
    const g = wrap(graph, {
      download: async () => { await B.svc.saveBody(bId, '# Groceries\nlocal during download'); },
    });
    const res = await B.sync(g);
    expect(res.status).toBe('ok');
    expect((await live(B.store)).map(body).sort()).toEqual([
      '# Groceries\nlocal during download',
      '# Groceries\nremote',
    ]);
    expect(res.conflicts).toBe(1);
  });

  it('2. deletions of unknown items (e.g. folders) are ignored', async () => {
    const { graph, A, aId } = await shared();
    const g = wrap(graph, {
      delta: (_a, r) => ({ ...r, items: [...r.items, { id: 'folder-9', path: '', eTag: '', cTag: '', deleted: true }] }),
    });
    expect(await A.sync(g)).toEqual({ status: 'ok', conflicts: 0 });
    expect(await A.store.get(aId)).not.toBeNull();
  });

  it('3. conflict copy path taken locally gets -2', async () => {
    const { A, B, aId, bId } = await shared();
    const taken = makeConflictCopy('', 'notes/groceries.md', 'iphone', B.now()).path;
    await B.store.put({
      localId: 'X', driveItemId: null, path: taken.toUpperCase(), content: 'other', baseContent: null,
      remoteETag: null, remoteCTag: null, dirty: true, pendingRename: null, deleted: false,
    });
    await A.svc.saveBody(aId, '# Groceries\nA');
    await A.sync();
    await B.svc.saveBody(bId, '# Groceries\nB');
    expect((await B.sync()).conflicts).toBe(1);
    const copy = (await live(B.store)).find((r) => body(r) === '# Groceries\nB')!;
    expect(copy.path).toBe('notes/groceries (conflict iphone 2026-12-06 1432)-2.md');
  });

  it('3. conflict copy whose path exists remotely is uploaded with -2', async () => {
    const { graph, A, B, aId, bId } = await shared();
    const copyPath = makeConflictCopy('', 'notes/groceries.md', 'iphone', B.now()).path;
    await A.svc.saveBody(aId, '# Groceries\nA');
    await A.sync();
    await B.svc.saveBody(bId, '# Groceries\nB');
    // Something lands at the copy path after B's pull but before its push.
    const g = wrap(graph, { delta: async () => { await graph.uploadNew(copyPath, 'unrelated'); } });
    expect((await B.sync(g)).conflicts).toBe(1);
    const copy = (await live(B.store)).find((r) => body(r) === '# Groceries\nB')!;
    expect(copy.path).toBe('notes/groceries (conflict iphone 2026-12-06 1432)-2.md');
    expect(copy.dirty).toBe(false);
    expect(await remote(graph)).toHaveLength(3);
  });

  it('7. deleteRemote: edited elsewhere after our pull -> restored, not deleted', async () => {
    const { graph, A, aId } = await shared();
    await A.svc.deleteFile(aId);
    const g = wrap(graph, { delta: async () => { graph.edit('notes/groceries.md', 'edited elsewhere'); } });
    await A.sync(g);
    const a = (await A.store.get(aId))!;
    expect(a).toMatchObject({ deleted: false, dirty: false, content: 'edited elsewhere' });
    expect(await remote(graph)).toHaveLength(1);
  });

  it('7. deleteRemote: item already gone (404) -> purged locally', async () => {
    const { graph, A, aId } = await shared();
    await A.svc.deleteFile(aId);
    const g = wrap(graph, { delta: async () => { graph.removePath('notes/groceries.md'); } });
    expect((await A.sync(g)).status).toBe('ok');
    expect(await A.store.get(aId)).toBeNull();
  });

  it('7. deleteRemote: unchanged remote is deleted and the record purged', async () => {
    const { graph, A, aId } = await shared();
    await A.svc.deleteFile(aId);
    await A.sync();
    expect(await A.store.get(aId)).toBeNull();
    expect(await remote(graph)).toHaveLength(0);
  });

  it('8. updateMeta: remote rename keeps local dirty content', async () => {
    const { graph, A, B, aId, bId } = await shared();
    await A.svc.saveBody(aId, '# Groceries\nmine');
    await graph.rename((await B.store.get(bId))!.driveItemId!, 'notes/food.md');
    await A.sync();
    const a = (await A.store.get(aId))!;
    expect(a.path).toBe('notes/food.md');
    expect(body(a)).toBe('# Groceries\nmine');
    expect(a.dirty).toBe(false); // uploaded after the meta update
    expect(body({ content: await graph.download(a.driveItemId!) } as FileRecord)).toBe('# Groceries\nmine');
  });

  it('10. rename NameConflict adds -2 to both local path and target', async () => {
    const { graph, A, B } = setup();
    const n = await A.svc.createNote();
    await A.svc.saveBody(n.localId, '# Plan');
    await A.sync();
    const other = await B.svc.createNote();
    await B.svc.saveBody(other.localId, '# Plan\nfrom B');
    await B.svc.applyTitleRename(other.localId); // notes/plan.md
    await B.sync();
    await A.svc.applyTitleRename(n.localId); // A doesn't know B's plan.md yet
    // Hide B's file from A's pull so the clash happens on the rename itself.
    await A.store.setMeta('deltaLink', (await graph.delta(null)).deltaLink);
    await A.sync();
    const a = (await A.store.get(n.localId))!;
    expect(a.path).toBe('notes/plan-2.md');
    expect(a.pendingRename).toBeNull();
    expect((await graph.getItem(a.driveItemId!)).path).toBe('notes/plan-2.md');
  });

  it('10. PreconditionFailed with same cTag (remote renamed): takes new eTag and retries', async () => {
    const { graph, A, aId } = await shared();
    await A.svc.saveBody(aId, '# Groceries\nmine');
    const id = (await A.store.get(aId))!.driveItemId!;
    const g = wrap(graph, { delta: async () => { await graph.rename(id, 'notes/food.md'); } });
    expect(await A.sync(g)).toEqual({ status: 'ok', conflicts: 0 });
    const a = (await A.store.get(aId))!;
    expect(a.dirty).toBe(false);
    expect(a.path).toBe('notes/food.md');
    expect(body({ content: await graph.download(id) } as FileRecord)).toBe('# Groceries\nmine');
  });

  it('10. PreconditionFailed with changed cTag: conflict copy, remote text kept', async () => {
    const { graph, A, aId } = await shared();
    await A.svc.saveBody(aId, '# Groceries\nmine');
    const g = wrap(graph, { delta: async () => { graph.edit('notes/groceries.md', 'theirs'); } });
    expect(await A.sync(g)).toEqual({ status: 'ok', conflicts: 1 });
    const a = (await A.store.get(aId))!;
    expect(a).toMatchObject({ content: 'theirs', baseContent: 'theirs', dirty: false });
    const copy = (await live(A.store)).find((r) => r.localId !== aId)!;
    expect(body(copy)).toBe('# Groceries\nmine');
    expect(copy.path).toBe('notes/groceries (conflict pc 2026-12-06 1432).md');
    expect(copy.driveItemId).toBeTruthy(); // uploaded in the same run
    expect(await remote(graph)).toHaveLength(2);
  });

  it('11. deltaLink is not saved when the pull fails midway', async () => {
    const { graph, A, B } = setup();
    await A.svc.createIdea('one');
    A.advance(1000);
    await A.svc.createIdea('two');
    await A.sync();
    let n = 0;
    const g = wrap(graph, { download: () => { if (++n === 2) throw new Offline(); } });
    expect((await B.sync(g)).status).toBe('offline');
    expect(await B.store.getMeta('deltaLink')).toBeNull();
    expect(await B.sync()).toEqual({ status: 'ok', conflicts: 0 });
    expect(await live(B.store)).toHaveLength(2);
  });

  it('11. full re-scan notices files deleted remotely while the link was expired', async () => {
    const { graph, A, B, bId } = await shared();
    await A.svc.deleteFile((await one(A.store)).localId);
    await A.sync();
    graph.expireDelta();
    expect(await B.sync()).toEqual({ status: 'ok', conflicts: 0 });
    expect(await B.store.get(bId)).toBeNull();
  });

  it('12. other errors give status error with message', async () => {
    const { graph, A } = setup();
    const g = wrap(graph, { delta: () => { throw new Error('boom'); } });
    expect(await A.sync(g)).toEqual({ status: 'error', conflicts: 0, message: 'boom' });
  });

  it('12. Offline during push leaves the record dirty for the next run', async () => {
    const { graph, A } = setup();
    const idea = await A.svc.createIdea('x');
    const failing = { ...graph, uploadNew: async () => { throw new Offline(); } } as GraphClient;
    expect((await A.sync(failing)).status).toBe('offline');
    expect((await A.store.get(idea.localId))!.dirty).toBe(true);
    expect(await A.sync()).toEqual({ status: 'ok', conflicts: 0 });
    expect((await A.store.get(idea.localId))!.dirty).toBe(false);
  });
});
