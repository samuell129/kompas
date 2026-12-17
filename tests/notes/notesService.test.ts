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
  it('createIdea with a url saves the url field and keeps the link as the body', async () => {
    const { svc } = setup();
    const r = await svc.createIdea('https://a.cz/x', { url: 'https://a.cz/x' });
    const p = parseNote(r.content);
    expect(p.extra.url).toBe('https://a.cz/x');
    expect(p.body).toBe('https://a.cz/x');
  });

  it('an Inbox file without a YAML header gets one of type idea (its folder), not note, when saved or archived', async () => {
    const { svc, store } = setup();
    const plain = (localId: string, path: string): FileRecord => ({
      localId,
      driveItemId: 'D9',
      path,
      content: 'Call the plumber',
      baseContent: 'Call the plumber',
      remoteETag: 'e',
      remoteCTag: 'c',
      dirty: false,
      pendingRename: null,
      deleted: false,
    });
    await store.put(plain('A', 'inbox/plumber.md'));
    await svc.saveBody('A', 'Call the plumber today');
    expect(parseNote((await store.get('A'))!.content)).toMatchObject({
      type: 'idea',
      body: 'Call the plumber today',
      hadFrontmatter: true,
    });
    await store.put(plain('B', 'inbox/other.md'));
    await svc.archive('B');
    expect(parseNote((await store.get('B'))!.content)).toMatchObject({ type: 'idea', body: 'Call the plumber' });
    await store.put(plain('C', 'notes/plain.md'));
    await svc.saveBody('C', 'A plain note');
    expect(parseNote((await store.get('C'))!.content).type).toBe('note');
  });

  it('a retried save: a note deleted on this device stays deleted; one deleted by sync comes back with the text', async () => {
    const { svc, store } = setup();
    const a = await svc.createNote();
    const b = uploaded(await svc.createNote());
    await store.put(b);
    svc.keepSaving(a.localId, 'typed in a', '');
    svc.keepSaving(b.localId, 'typed in b', '');
    await svc.deleteFile(a.localId); // deleted here: its retry is cancelled
    await store.put({ ...(await store.get(b.localId))!, deleted: true }); // deleted by sync: typed text wins, as in the editor
    await new Promise((r) => setTimeout(r, 1300));
    const live = (await store.getAll()).filter((r) => !r.deleted);
    expect(live.map((r) => parseNote(r.content).body)).toEqual(['typed in b']);
  });

  it('archive hides an idea from the list as a field; unarchive brings it back', async () => {
    const { svc, store } = setup();
    const r = await svc.createIdea('later');
    await svc.archive(r.localId);
    expect(await svc.list('inbox')).toHaveLength(0);
    const stored = (await store.get(r.localId))!;
    expect(parseNote(stored.content).extra.archived).toBe(true);
    expect(stored.dirty).toBe(true);
    await svc.unarchive(r.localId);
    expect((await svc.list('inbox')).map((x) => x.localId)).toEqual([r.localId]);
    expect(parseNote((await store.get(r.localId))!.content).extra.archived).toBeUndefined();
  });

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

  describe('saveBody vs changes made by sync', () => {
    it('saves normally when baseBody matches the stored body', async () => {
      const { store, svc } = setup();
      const r = await svc.createNote();
      await store.put(uploaded(r));
      expect(await svc.saveBody(r.localId, '# A\nmine', '')).toEqual({ kind: 'saved' });
      const got = (await store.get(r.localId))!;
      expect(parseNote(got.content).body).toBe('# A\nmine');
      expect(got.dirty).toBe(true);
      expect((await store.getAll()).length).toBe(1);
    });

    it('stale baseBody: keeps the newer stored text and saves the editor text as a conflict copy', async () => {
      const { store, svc } = setup();
      const r = await svc.createNote();
      const origId = parseNote(r.content).id;
      const p = parseNote(r.content);
      p.body = '# Plan\nfrom remote';
      // sync downloaded newer text while the editor still had ''
      await store.put(uploaded({ ...r, path: 'notes/plan.md', content: serializeNote(p) }));
      const res = await svc.saveBody(r.localId, '# Plan\ntyped here', '');
      expect(res.kind).toBe('conflict');
      if (res.kind !== 'conflict') return;
      const orig = (await store.get(r.localId))!;
      expect(parseNote(orig.content).body).toBe('# Plan\nfrom remote');
      expect(orig.dirty).toBe(false);
      const copy = (await store.get(res.copyLocalId))!;
      expect(copy.path).toBe('notes/plan (conflict pc 2026-12-06 1432).md');
      const cp = parseNote(copy.content);
      expect(cp.body).toBe('# Plan\ntyped here');
      expect(cp.extra.conflictOf).toBe(origId);
      expect(cp.id).not.toBe(origId);
      expect(copy).toMatchObject({ driveItemId: null, dirty: true, deleted: false, baseContent: null, pendingRename: null });
    });

    it('conflict copy path is made unique', async () => {
      const { store, svc } = setup();
      const r = await svc.createNote();
      const p = parseNote(r.content);
      p.body = 'remote';
      await store.put(uploaded({ ...r, path: 'notes/plan.md', content: serializeNote(p) }));
      const a = await svc.saveBody(r.localId, 'one', '');
      const b = await svc.saveBody(r.localId, 'two', '');
      if (a.kind !== 'conflict' || b.kind !== 'conflict') throw new Error('expected conflicts');
      expect((await store.get(a.copyLocalId))!.path).toBe('notes/plan (conflict pc 2026-12-06 1432).md');
      expect((await store.get(b.copyLocalId))!.path).toBe('notes/plan (conflict pc 2026-12-06 1432)-2.md');
    });

    it('stale baseBody but same text as stored: no copy', async () => {
      const { store, svc } = setup();
      const r = await svc.createNote();
      await svc.saveBody(r.localId, 'same');
      expect(await svc.saveBody(r.localId, 'same', 'old')).toEqual({ kind: 'saved' });
      expect((await store.getAll()).length).toBe(1);
    });

    it('re-creates a removed record as a new dirty note with the editor body', async () => {
      const { store, svc } = setup();
      const r = await svc.createNote();
      await store.put(uploaded({ ...r, path: 'notes/groceries.md' }));
      await svc.createNote(); // notes/untitled.md is taken
      await store.remove(r.localId); // remote deletion applied by sync
      const res = await svc.saveBody(r.localId, '# Groceries\nmilk', '');
      expect(res.kind).toBe('recreated');
      if (res.kind !== 'recreated') return;
      expect(res.localId).not.toBe(r.localId);
      const n = (await store.get(res.localId))!;
      expect(n.path).toBe('notes/groceries.md');
      expect(parseNote(n.content).body).toBe('# Groceries\nmilk');
      expect(n).toMatchObject({ driveItemId: null, dirty: true, deleted: false, baseContent: null });
    });

    it('re-creates a locally deleted record under a unique name', async () => {
      const { store, svc } = setup();
      const r = await svc.createNote();
      await store.put(uploaded({ ...r, path: 'notes/untitled.md', deleted: true }));
      await svc.createNote(); // takes notes/untitled.md (deleted record does not count)
      const res = await svc.saveBody(r.localId, '# Untitled\nkept text', '');
      if (res.kind !== 'recreated') throw new Error('expected recreated');
      const n = (await store.get(res.localId))!;
      expect(n.path).toBe('notes/untitled-2.md');
      expect(parseNote(n.content).body).toBe('# Untitled\nkept text');
      expect((await store.get(r.localId))!.deleted).toBe(true); // the deletion still syncs
    });
  });

  it('getDeviceTag generates once and persists', async () => {
    const store = createMemoryStore();
    const t = await getDeviceTag(store, 'web');
    expect(t).toMatch(/^pc[a-z0-9]{4}$/);
    expect(await getDeviceTag(store, 'ios')).toBe(t);
    expect(await getDeviceTag(createMemoryStore(), 'ios')).toMatch(/^iphone[a-z0-9]{4}$/);
  });
});

describe('conflict resolution', () => {
  async function withConflict() {
    const { store, svc } = setup();
    const orig = await svc.createNote();
    await svc.saveBody(orig.localId, 'theirs text');
    const origId = parseNote((await store.get(orig.localId))!.content).id!;
    // saveBody against a stale base makes a conflict copy holding "my text"
    const res = await svc.saveBody(orig.localId, 'my text', 'stale base');
    if (res.kind !== 'conflict') throw new Error('expected conflict');
    return { store, svc, orig, origId, copyId: res.copyLocalId };
  }

  it('listConflicts pairs each copy with its original', async () => {
    const { svc, orig, copyId } = await withConflict();
    const list = await svc.listConflicts();
    expect(list).toHaveLength(1);
    expect(list[0].copy.localId).toBe(copyId);
    expect(list[0].original?.localId).toBe(orig.localId);
  });

  it('keep mine: original gets the copy body, copy is deleted', async () => {
    const { store, svc, orig, copyId } = await withConflict();
    await svc.resolveConflictKeepMine(copyId);
    expect(parseNote((await store.get(orig.localId))!.content).body).toBe('my text');
    expect(await store.get(copyId)).toBeNull(); // never uploaded: removed outright
    expect(await svc.listConflicts()).toHaveLength(0);
  });

  it('keep mine on an uploaded copy marks it deleted and dirties the original', async () => {
    const { store, svc, orig, copyId } = await withConflict();
    await store.put({ ...uploaded((await store.get(orig.localId))!), driveItemId: 'O' });
    await store.put({ ...uploaded((await store.get(copyId))!), driveItemId: 'C' });
    await svc.resolveConflictKeepMine(copyId);
    expect((await store.get(copyId))!.deleted).toBe(true);
    const o = (await store.get(orig.localId))!;
    expect(o.dirty).toBe(true);
    expect(parseNote(o.content).body).toBe('my text');
  });

  it('keep mine on a settings conflict keeps the copy fields, not only its body', async () => {
    const store = createMemoryStore();
    const svc = createNotesService(store, 'pc');
    const rec = (localId: string, path: string, content: string): FileRecord => ({
      localId, driveItemId: null, path, content, baseContent: null, remoteETag: null, remoteCTag: null,
      dirty: true, pendingRename: null, deleted: false,
    });
    const orig = rec('S1', '.kompas/settings.md', '---\nid: 01SET\ntype: settings\nname: Sam\n---\n');
    await store.put(orig);
    await store.put(rec('S2', '.kompas/settings (conflict iphone 2026-12-08 0900).md',
      '---\nid: 01COPY\ntype: settings\nname: Samuel\nconflictOf: 01SET\n---\n'));
    const [{ copy }] = await svc.listConflicts();
    await svc.resolveConflictKeepMine(copy.localId);
    const p = parseNote((await store.get(orig.localId))!.content);
    expect(p.extra.name).toBe('Samuel');
    expect(p.id).toBe('01SET');
    expect(p.type).toBe('settings');
    expect(p.extra.conflictOf).toBeUndefined();
  });

  it('keep mine with the original gone only removes conflictOf (text kept)', async () => {
    const { store, svc, orig, copyId } = await withConflict();
    await svc.deleteFile(orig.localId);
    await svc.resolveConflictKeepMine(copyId);
    const c = (await store.get(copyId))!;
    expect(c.deleted).toBe(false);
    const p = parseNote(c.content);
    expect(p.body).toBe('my text');
    expect(p.extra.conflictOf).toBeUndefined();
  });

  it('keep theirs deletes the copy and leaves the original alone', async () => {
    const { store, svc, orig, copyId } = await withConflict();
    await svc.resolveConflictKeepTheirs(copyId);
    expect(await store.get(copyId)).toBeNull();
    expect(parseNote((await store.get(orig.localId))!.content).body).toBe('theirs text');
  });

  it('keep both removes conflictOf from the copy and keeps its body', async () => {
    const { store, svc, orig, copyId } = await withConflict();
    await svc.resolveConflictKeepBoth(copyId);
    const c = (await store.get(copyId))!;
    const p = parseNote(c.content);
    expect(p.extra.conflictOf).toBeUndefined();
    expect(p.body).toBe('my text');
    expect(c.dirty).toBe(true);
    expect(parseNote((await store.get(orig.localId))!.content).body).toBe('theirs text');
    expect(await svc.listConflicts()).toHaveLength(0);
  });

  it('resolving a copy that no longer exists is a no-op', async () => {
    const { svc } = setup();
    await expect(svc.resolveConflictKeepMine('nope')).resolves.toBeUndefined();
    await expect(svc.resolveConflictKeepTheirs('nope')).resolves.toBeUndefined();
    await expect(svc.resolveConflictKeepBoth('nope')).resolves.toBeUndefined();
  });
});

test('setFields sets a field, and null removes it, keeping the body', async () => {
  const { svc, store } = setup();
  const r = await svc.createNote({ collection: 'health', section: 'health' });
  await svc.setFields(r.localId, { group: 'abc' });
  let p = parseNote((await store.get(r.localId))!.content);
  expect(p.extra).toEqual({ collection: 'health', section: 'health', group: 'abc' });
  await svc.setFields(r.localId, { group: null });
  p = parseNote((await store.get(r.localId))!.content);
  expect(p.extra).toEqual({ collection: 'health', section: 'health' });
  expect(p.body).toBe('');
});

describe('tags and ids (links between notes, tags on notes)', () => {
  it('setTags saves clean, unique tags in the header and keeps the text', async () => {
    const { svc, store } = setup();
    const r = await svc.createNote();
    await svc.saveBody(r.localId, '# Bean soup\nSoak.');
    await svc.setTags(r.localId, ['Recipe', 'recipe', ' winter ', '']);
    const p = parseNote((await store.get(r.localId))!.content);
    expect(p.tags).toEqual(['recipe', 'winter']);
    expect(p.body).toBe('# Bean soup\nSoak.');
  });

  it('ensureId returns a note\'s id; a file written without a header (by hand) gets one once', async () => {
    const { svc, store } = setup();
    const made = await svc.createNote();
    expect(await svc.ensureId(made.localId)).toBe(parseNote(made.content).id);
    const r: FileRecord = { localId: 'L1', driveItemId: null, path: 'notes/hand.md', content: '# By hand', baseContent: null, remoteETag: null, remoteCTag: null, dirty: false, pendingRename: null, deleted: false };
    await store.put(r);
    const id = await svc.ensureId(r.localId);
    expect(id).toMatch(/^[0-9A-Z]{26}$/);
    expect(parseNote((await store.get(r.localId))!.content).id).toBe(id);
    expect(await svc.ensureId(r.localId)).toBe(id);
  });

  it('renameTag changes it in every note (merging duplicates); removeTag takes it out', async () => {
    const { svc, store } = setup();
    const a = await svc.createNote();
    const b = await svc.createNote();
    await svc.setTags(a.localId, ['recipes', 'soup']);
    await svc.setTags(b.localId, ['recipe', 'recipes']);
    await svc.renameTag('recipes', 'Recipe');
    const tags = async (id: string) => parseNote((await store.get(id))!.content).tags;
    expect(await tags(a.localId)).toEqual(['recipe', 'soup']);
    expect(await tags(b.localId)).toEqual(['recipe']);
    await svc.removeTag('soup');
    expect(await tags(a.localId)).toEqual(['recipe']);
  });
});
