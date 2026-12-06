import { createMemoryStore } from '../../src/store';
import { createNotesService, getDeviceTag } from '../../src/notes/notesService';
import { parseNote, serializeNote } from '../../src/model/note';
import type { FileRecord } from '../../src/model/types';

const T0 = new Date(2026, 11, 6, 14, 32, 0);

function setup(start = T0) {
  const store = createMemoryStore();
  let t = start.getTime();
  const clock = { advance: (ms: number) => (t += ms) };
  const svc = createNotesService(store, 'pc', () => new Date(t));
  return { store, svc, clock };
}

function uploaded(r: FileRecord): FileRecord {
  return { ...r, driveItemId: 'D1', baseContent: r.content, remoteETag: 'e', remoteCTag: 'c', dirty: false };
}

describe('notesService', () => {
  it('createIdea writes an inbox file with type idea and the text as body', async () => {
    const { svc } = setup();
    const r = await svc.createIdea('buy milk');
    expect(r.path).toBe('inbox/2026-12-06-143200-pc.md');
    const p = parseNote(r.content);
    expect(p.type).toBe('idea');
    expect(p.body).toBe('buy milk');
    expect(r).toMatchObject({
      driveItemId: null, baseContent: null, remoteETag: null, remoteCTag: null,
      dirty: true, pendingRename: null, deleted: false,
    });
    expect(r.localId).toBeTruthy();
  });

  it('createIdea twice in the same second gives distinct paths', async () => {
    const { svc } = setup();
    const a = await svc.createIdea('a');
    const b = await svc.createIdea('b');
    const c = await svc.createIdea('c');
    expect(a.path).toBe('inbox/2026-12-06-143200-pc.md');
    expect(b.path).toBe('inbox/2026-12-06-143200-pc-2.md');
    expect(c.path).toBe('inbox/2026-12-06-143200-pc-3.md');
  });

  it('createNote makes notes/untitled(-n).md', async () => {
    const { svc } = setup();
    const a = await svc.createNote();
    const b = await svc.createNote();
    expect(a.path).toBe('notes/untitled.md');
    expect(b.path).toBe('notes/untitled-2.md');
    expect(parseNote(a.content).type).toBe('note');
  });

  it('saveBody keeps unknown frontmatter and updates updated', async () => {
    const { store, svc, clock } = setup();
    const r = await svc.createNote();
    const p = parseNote(r.content);
    p.extra.color = 'red';
    await store.put(uploaded({ ...r, content: serializeNote(p) }));
    clock.advance(60_000);
    await svc.saveBody(r.localId, 'new body');
    const got = (await store.get(r.localId))!;
    const q = parseNote(got.content);
    expect(q.extra.color).toBe('red');
    expect(q.body).toBe('new body');
    expect(q.id).toBe(p.id);
    expect(q.updated).toBe(new Date(T0.getTime() + 60_000).toISOString());
    expect(got.dirty).toBe(true);
  });

  it('applyTitleRename renames to the slug and sets pendingRename', async () => {
    const { store, svc } = setup();
    const r = await svc.createNote();
    await store.put(uploaded(r));
    await svc.saveBody(r.localId, '# Groceries');
    await svc.applyTitleRename(r.localId);
    const got = (await store.get(r.localId))!;
    expect(got.path).toBe('notes/groceries.md');
    expect(got.pendingRename).toBe('groceries.md');
  });

  it('applyTitleRename on a never-uploaded note only changes path', async () => {
    const { store, svc } = setup();
    const r = await svc.createNote();
    await svc.saveBody(r.localId, '# Groceries');
    await svc.applyTitleRename(r.localId);
    const got = (await store.get(r.localId))!;
    expect(got.path).toBe('notes/groceries.md');
    expect(got.pendingRename).toBeNull();
  });

  it('applyTitleRename avoids existing names', async () => {
    const { store, svc } = setup();
    const a = await svc.createNote();
    await svc.saveBody(a.localId, '# Groceries');
    await svc.applyTitleRename(a.localId);
    const b = await svc.createNote();
    await store.put(uploaded((await store.get(b.localId))!));
    await svc.saveBody(b.localId, '# Groceries');
    await svc.applyTitleRename(b.localId);
    const got = (await store.get(b.localId))!;
    expect(got.path).toBe('notes/groceries-2.md');
    expect(got.pendingRename).toBe('groceries-2.md');
    // stable on repeat
    await svc.applyTitleRename(b.localId);
    expect((await store.get(b.localId))!.path).toBe('notes/groceries-2.md');
  });

  it('applyTitleRename does nothing for inbox files or an unchanged slug', async () => {
    const { store, svc } = setup();
    const idea = await svc.createIdea('# Hello');
    await svc.applyTitleRename(idea.localId);
    expect(await store.get(idea.localId)).toEqual(idea);

    const n = await svc.createNote();
    await svc.saveBody(n.localId, '# Untitled');
    const before = (await store.get(n.localId))!;
    await svc.applyTitleRename(n.localId);
    expect(await store.get(n.localId)).toEqual(before);
  });

  it('makeNote moves an idea to notes and sets type note', async () => {
    const { store, svc } = setup();
    const r = await svc.createIdea('Plan trip\nmore');
    await store.put(uploaded(r));
    await svc.makeNote(r.localId);
    const got = (await store.get(r.localId))!;
    expect(got.path).toBe('notes/plan-trip.md');
    expect(got.pendingRename).toBe('plan-trip.md');
    expect(got.dirty).toBe(true);
    expect(parseNote(got.content).type).toBe('note');
    expect(parseNote(got.content).body).toBe('Plan trip\nmore');
  });

  it('makeNote on a never-uploaded idea leaves pendingRename null', async () => {
    const { store, svc } = setup();
    const r = await svc.createIdea('Plan trip');
    await svc.makeNote(r.localId);
    const got = (await store.get(r.localId))!;
    expect(got.path).toBe('notes/plan-trip.md');
    expect(got.pendingRename).toBeNull();
  });

  it('deleteFile on a never-uploaded file removes the record; on an uploaded one sets deleted', async () => {
    const { store, svc } = setup();
    const a = await svc.createNote();
    await svc.deleteFile(a.localId);
    expect(await store.get(a.localId)).toBeNull();

    const b = await svc.createNote();
    await store.put(uploaded(b));
    await svc.deleteFile(b.localId);
    expect((await store.get(b.localId))!.deleted).toBe(true);
  });

  it('list sorts newest first and hides deleted', async () => {
    const { store, svc, clock } = setup();
    const a = await svc.createNote();
    clock.advance(1000);
    const b = await svc.createNote();
    clock.advance(1000);
    const c = await svc.createNote();
    await svc.createIdea('x');
    await store.put({ ...(await store.get(b.localId))!, deleted: true });
    clock.advance(1000);
    await svc.saveBody(a.localId, 'touched');
    const l = await svc.list('notes');
    expect(l.map((r) => r.localId)).toEqual([a.localId, c.localId]);
    expect((await svc.list('inbox')).length).toBe(1);
  });

  it('concurrent saveBody and applyTitleRename keep both body and new path', async () => {
    const { store, svc } = setup();
    const r = await svc.createNote();
    await store.put(uploaded(r));
    await svc.saveBody(r.localId, '# Old');
    await Promise.all([svc.saveBody(r.localId, '# Groceries\nmilk'), svc.applyTitleRename(r.localId)]);
    await svc.applyTitleRename(r.localId);
    const got = (await store.get(r.localId))!;
    expect(parseNote(got.content).body).toBe('# Groceries\nmilk');
    expect(got.path).toBe('notes/groceries.md');
  });

  it('concurrent createIdea calls get distinct paths', async () => {
    const { svc } = setup();
    const [a, b] = await Promise.all([svc.createIdea('a'), svc.createIdea('b')]);
    expect(a.path).not.toBe(b.path);
  });

  it('makeNote ignores notes and deleted records; saveBody ignores unchanged body', async () => {
    const { store, svc } = setup();
    const n = await svc.createNote();
    await svc.makeNote(n.localId);
    expect(await store.get(n.localId)).toEqual(n);
    await svc.saveBody(n.localId, '');
    expect(await store.get(n.localId)).toEqual(n);
  });

  it('getDeviceTag generates once and persists', async () => {
    const store = createMemoryStore();
    const t = await getDeviceTag(store, 'web');
    expect(t).toMatch(/^pc[a-z0-9]{4}$/);
    expect(await getDeviceTag(store, 'ios')).toBe(t);
    expect(await getDeviceTag(createMemoryStore(), 'ios')).toMatch(/^iphone[a-z0-9]{4}$/);
  });
});
