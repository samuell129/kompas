import { createFakeGraph } from '../../src/graph/fakeGraph';
import { NameConflict, PreconditionFailed, ResyncRequired } from '../../src/graph/GraphClient';

describe('fakeGraph', () => {
  it('uploadNew twice at the same path throws NameConflict', async () => {
    const g = createFakeGraph();
    await g.uploadNew('inbox/a.md', 'x');
    await expect(g.uploadNew('inbox/a.md', 'y')).rejects.toBeInstanceOf(NameConflict);
    await expect(g.uploadNew('INBOX/A.md', 'y')).rejects.toBeInstanceOf(NameConflict);
  });

  it('uploadExisting with a stale eTag throws PreconditionFailed', async () => {
    const g = createFakeGraph();
    const a = await g.uploadNew('inbox/a.md', 'x');
    const b = await g.uploadExisting(a.id, 'y', a.eTag);
    expect(b.eTag).not.toBe(a.eTag);
    expect(b.cTag).not.toBe(a.cTag);
    await expect(g.uploadExisting(a.id, 'z', a.eTag)).rejects.toBeInstanceOf(PreconditionFailed);
    expect(await g.download(a.id)).toBe('y');
  });

  it('rename changes eTag but not cTag, and moves between folders', async () => {
    const g = createFakeGraph();
    const a = await g.uploadNew('inbox/a.md', 'x');
    const b = await g.rename(a.id, 'notes/groceries.md');
    expect(b.path).toBe('notes/groceries.md');
    expect(b.eTag).not.toBe(a.eTag);
    expect(b.cTag).toBe(a.cTag);
    expect(await g.getByPath('inbox/a.md')).toBeNull();
    expect((await g.getByPath('notes/groceries.md'))?.id).toBe(a.id);
  });

  it('rename to the same path is a no-op; to a taken path throws NameConflict', async () => {
    const g = createFakeGraph();
    const a = await g.uploadNew('inbox/a.md', 'x');
    const same = await g.rename(a.id, 'inbox/a.md');
    expect(same).toEqual(a);
    await g.uploadNew('notes/b.md', 'y');
    await expect(g.rename(a.id, 'notes/B.md')).rejects.toBeInstanceOf(NameConflict);
  });

  it('delta(null) returns all current items; delta(link) returns only changes since', async () => {
    const g = createFakeGraph();
    const a = await g.uploadNew('inbox/a.md', 'x');
    const b = await g.uploadNew('inbox/b.md', 'y');
    const first = await g.delta(null);
    expect(first.items.map((i) => i.path).sort()).toEqual(['inbox/a.md', 'inbox/b.md']);
    const none = await g.delta(first.deltaLink);
    expect(none.items).toEqual([]);
    g.edit('inbox/a.md', 'changed');
    g.removePath('inbox/b.md');
    const second = await g.delta(first.deltaLink);
    const byId = Object.fromEntries(second.items.map((i) => [i.id, i]));
    expect(byId[a.id].deleted).toBe(false);
    expect(byId[b.id].deleted).toBe(true);
    expect(second.items).toHaveLength(2);
    const all = await g.delta(null);
    expect(all.items.map((i) => i.id)).toEqual([a.id]);
    expect(await g.download(a.id)).toBe('changed');
  });

  it('getByPath, getItem, remove', async () => {
    const g = createFakeGraph();
    const a = await g.uploadNew('notes/a.md', 'x');
    expect(await g.getItem(a.id)).toEqual(a);
    await g.remove(a.id);
    expect(await g.getByPath('notes/a.md')).toBeNull();
  });

  it('expireDelta makes the next delta(link) throw ResyncRequired', async () => {
    const g = createFakeGraph();
    const first = await g.delta(null);
    g.expireDelta();
    await expect(g.delta(first.deltaLink)).rejects.toBeInstanceOf(ResyncRequired);
    const fresh = await g.delta(null);
    await expect(g.delta(fresh.deltaLink)).resolves.toBeDefined();
  });
});
