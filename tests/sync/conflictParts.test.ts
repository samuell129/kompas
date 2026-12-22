// A clash in one field of a day: the rest of the day merges, and choosing a version changes only that field.
import { createDayService } from '../../src/days/days';
import { createFakeGraph } from '../../src/graph/fakeGraph';
import { parseNote } from '../../src/model/note';
import { createNotesService } from '../../src/notes/notesService';
import { createSettingsService } from '../../src/settings/sharedSettings';
import { createMemoryStore } from '../../src/store';
import type { Store } from '../../src/store/types';
import { runSync } from '../../src/sync/syncEngine';

const DAY = '2026-12-22';
const live = async (s: Store) => (await s.getAll()).filter((r) => !r.deleted);

async function clashed() {
  const graph = createFakeGraph();
  const pc = createMemoryStore();
  const phone = createMemoryStore();
  const sync = (store: Store, deviceTag: string) => runSync({ store, graph, deviceTag });
  const set = (s: Store, f: Record<string, unknown>) => createDayService(s).update(DAY, (x) => ({ ...x, ...f }));
  await set(pc, { 'journal-q': 'a' });
  await sync(pc, 'pc');
  await sync(phone, 'iphone');
  await set(phone, { 'journal-q': 'phone', 'habit-bible': true });
  await set(pc, { 'journal-q': 'pc', weight: 80 });
  await sync(phone, 'iphone');
  await sync(pc, 'pc');
  const copy = (await live(pc)).find((r) => parseNote(r.content).extra.conflictOf)!;
  return { pc, phone, sync, set, copy, service: createNotesService(pc, 'pc') };
}

test('the day keeps every field that did not clash, on both devices', async () => {
  const c = await clashed();
  await c.sync(c.phone, 'iphone');
  for (const s of [c.pc, c.phone])
    expect((await createDayService(s).get(DAY))!.fields).toEqual({ 'journal-q': 'phone', 'habit-bible': true, weight: 80 });
  expect(await live(c.pc)).toHaveLength(2);
});

test('keeping the copy changes only the field that clashed, also after later changes to the day', async () => {
  const c = await clashed();
  await c.set(c.pc, { 'habit-journal': true, weight: 81 });
  await c.service.resolveConflictKeepMine(c.copy.localId);
  expect((await createDayService(c.pc).get(DAY))!.fields).toEqual({
    'journal-q': 'pc',
    'habit-bible': true,
    'habit-journal': true,
    weight: 81,
  });
  expect(await live(c.pc)).toHaveLength(1);
});

test.each(['Mine', 'Theirs'] as const)('an old copy of the settings never takes a Private password away (keep %s)', async (which) => {
  const s = createMemoryStore();
  const settings = createSettingsService(s);
  const header = (salt: string) => ({ v: 1, rounds: 1, salt, pwIv: 'a', pwKey: 'a', rkSalt: 'a', rkIv: 'a', rkKey: 'a' }) as const;
  await settings.update({ name: 'Now', vault: header('now') });
  const now = (await s.getAll())[0];
  const id = parseNote(now.content).id;
  await s.put({
    ...now,
    localId: 'copy',
    driveItemId: null,
    path: '.kompas/settings (conflict pc 2026-12-22 1000).md',
    content: `---\nid: C\ntype: settings\nconflictOf: ${id}\nname: Copy\nvault: ${JSON.stringify(header('copy'))}\n---\n`,
  });
  const service = createNotesService(s, 'pc');
  await (which === 'Mine' ? service.resolveConflictKeepMine('copy') : service.resolveConflictKeepTheirs('copy'));
  const after = await settings.get();
  expect(after.name).toBe(which === 'Mine' ? 'Copy' : 'Now');
  expect(after.vault?.salt).toBe('now');
  expect(after.vaultOther.map((v) => v.salt)).toEqual(['copy']);
});

test('text typed after Undo stays when the delete meets a change from the other device', async () => {
  const graph = createFakeGraph();
  const s = createMemoryStore();
  const notes = createNotesService(s, 'pc');
  const note = await notes.createNote();
  await notes.saveBody(note.localId, 'v1');
  await runSync({ store: s, graph, deviceTag: 'pc' });
  const gone = await notes.deleteFile(note.localId);
  let edited = false;
  const busy = {
    ...graph,
    getItem: async (id: string) => {
      if (!edited) graph.edit(gone.path, gone.content.replace('v1', 'phone'));
      edited = true;
      return graph.getItem(id);
    },
    download: async (id: string) => {
      const text = await graph.download(id);
      await notes.restore(gone);
      await notes.saveBody(note.localId, 'typed after Undo');
      return text;
    },
  };
  await runSync({ store: s, graph: busy as never, deviceTag: 'pc' });
  expect((await live(s)).map((r) => parseNote(r.content).body).sort()).toEqual(['phone', 'typed after Undo']);
});
