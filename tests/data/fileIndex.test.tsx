import { createMemoryStore } from '../../src/store';
import type { FileRecord } from '../../src/model/types';
import { createFileIndex } from '../../src/data/fileIndex';

const rec = (localId: string, path: string, fm: string, body = '', more: Partial<FileRecord> = {}): FileRecord => ({
  localId,
  driveItemId: null,
  path,
  content: `---\n${fm}\n---\n${body}`,
  baseContent: null,
  remoteETag: null,
  remoteCTag: null,
  dirty: false,
  pendingRename: null,
  deleted: false,
  ...more,
});
const settle = () => new Promise((r) => setTimeout(r, 0));

test('lists live records with parsed fields; skips deleted', async () => {
  const store = createMemoryStore();
  await store.put(rec('a', 'days/2026-12-08.md', 'id: A\ntype: day\nweight: 80', 'hi'));
  await store.put(rec('b', 'notes/x.md', 'id: B\ntype: note', '', { deleted: true }));
  const ix = createFileIndex(store);
  await ix.ready();
  expect(ix.all()).toEqual([
    { localId: 'a', path: 'days/2026-12-08.md', folder: 'days', type: 'day', fields: { id: 'A', type: 'day', weight: 80 }, body: 'hi' },
  ]);
});

test('inFolder returns only that folder, case-insensitive; byPath finds one file', async () => {
  const store = createMemoryStore();
  await store.put(rec('a', 'days/2026-12-08.md', 'type: day'));
  await store.put(rec('b', 'notes/x.md', 'type: note'));
  await store.put(rec('c', '.kompas/settings.md', 'type: settings\nname: Sam'));
  const ix = createFileIndex(store);
  await ix.ready();
  expect(ix.inFolder('Days').map((e) => e.localId)).toEqual(['a']);
  expect(ix.inFolder('.kompas').map((e) => e.localId)).toEqual(['c']);
  expect(ix.byPath('.KOMPAS/settings.md')?.fields.name).toBe('Sam');
  expect(ix.byPath('nope.md')).toBeUndefined();
});

test('a file without frontmatter is listed with type note and no fields', async () => {
  const store = createMemoryStore();
  await store.put({ ...rec('a', 'notes/plain.md', ''), content: 'just text' });
  const ix = createFileIndex(store);
  await ix.ready();
  expect(ix.all()[0]).toMatchObject({ type: 'note', fields: {}, body: 'just text' });
});

test('a put updates the index and notifies once; all() keeps its identity until a change', async () => {
  const store = createMemoryStore();
  const ix = createFileIndex(store);
  await ix.ready();
  const before = ix.all();
  expect(ix.all()).toBe(before);
  let calls = 0;
  ix.subscribe(() => calls++);
  const v = ix.version();
  await store.put(rec('a', 'days/2026-12-08.md', 'type: day\nweight: 80'));
  await settle();
  expect(calls).toBe(1);
  expect(ix.version()).toBe(v + 1);
  expect(ix.all()).toHaveLength(1);
  expect(ix.all()).not.toBe(before);
});

test('a listener that subscribed before the first load is told when it finishes', async () => {
  const store = createMemoryStore();
  await store.put(rec('a', 'days/2026-12-08.md', 'type: day'));
  const ix = createFileIndex(store);
  const listener = jest.fn();
  ix.subscribe(listener);
  await ix.ready();
  expect(ix.all()).toHaveLength(1);
  expect(listener).toHaveBeenCalledTimes(1);
});

test('an unchanged put (same content) does not notify', async () => {
  const store = createMemoryStore();
  const r = rec('a', 'days/2026-12-08.md', 'type: day');
  await store.put(r);
  const ix = createFileIndex(store);
  await ix.ready();
  let calls = 0;
  ix.subscribe(() => calls++);
  await store.put({ ...r, dirty: true });
  await settle();
  expect(calls).toBe(0);
});

test('a removed record leaves the index', async () => {
  const store = createMemoryStore();
  await store.put(rec('a', 'days/2026-12-08.md', 'type: day'));
  const ix = createFileIndex(store);
  await ix.ready();
  await store.remove('a');
  await settle();
  expect(ix.all()).toEqual([]);
});

test('3000 records load in under 1500 ms', async () => {
  const store = createMemoryStore();
  for (let i = 0; i < 3000; i++) {
    const d = new Date(2020, 0, 1 + i);
    const key = d.toISOString().slice(0, 10);
    await store.put(
      rec(`r${i}`, `days/${key}.md`, `id: R${i}\ntype: day\nweight: ${70 + (i % 10)}\nhabits:\n  workout: true\n  bible: false`, 'notes'),
    );
  }
  const ix = createFileIndex(store);
  // CPU time of this test's process, not the wall clock: other jest workers on a busy PC don't count
  // against it, but a slower index still does.
  const t0 = process.cpuUsage();
  await ix.ready();
  const used = process.cpuUsage(t0);
  expect((used.user + used.system) / 1000).toBeLessThan(1500);
  expect(ix.inFolder('days')).toHaveLength(3000);
});

// ---------- React: useSharedSettings through NotesProvider ----------
import { Text } from 'react-native';
import { render, screen, waitFor } from '@testing-library/react-native';
import { NotesProvider } from '../../src/notes/NotesContext';
import { createNotesService } from '../../src/notes/notesService';
import { createSettingsService } from '../../src/settings/sharedSettings';
import { useSharedSettings } from '../../src/settings/useSharedSettings';

function Name() {
  const s = useSharedSettings();
  return <Text>{`name:${s.name}`}</Text>;
}

test('useSharedSettings shows the default, then the saved name', async () => {
  const store = createMemoryStore();
  await render(
    <NotesProvider value={{ store, service: createNotesService(store, 'pc') }}>
      <Name />
    </NotesProvider>,
  );
  expect(screen.getByText('name:')).toBeTruthy();
  await createSettingsService(store).update({ name: 'Sam' });
  await waitFor(() => expect(screen.getByText('name:Sam')).toBeTruthy());
});

test('a failed load does not stop later updates', async () => {
  const store = createMemoryStore();
  const ix = createFileIndex(store);
  await ix.ready();
  const getAll = store.getAll.bind(store);
  let fail = true;
  jest.spyOn(store, 'getAll').mockImplementation(() => {
    if (fail) {
      fail = false;
      return Promise.reject(new Error('disk busy'));
    }
    return getAll();
  });
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  await store.put(rec('a', 'notes/a.md', 'type: note'));
  await new Promise((r) => setTimeout(r, 20));
  await store.put(rec('b', 'notes/b.md', 'type: note'));
  await new Promise((r) => setTimeout(r, 20));
  expect(
    ix
      .all()
      .map((e) => e.localId)
      .sort(),
  ).toEqual(['a', 'b']);
});

test('wallpaper pictures (walls/) are not notes: the index, search and lists never see them', async () => {
  const store = createMemoryStore();
  await store.put(rec('w', 'walls/01ABC.md', 'id: 01ABC\ntype: wallpaper', 'data:image/jpeg;base64,AAAA'));
  await store.put(rec('n', 'notes/x.md', 'type: note'));
  const ix = createFileIndex(store);
  await ix.ready();
  expect(ix.all().map((e) => e.localId)).toEqual(['n']);
  expect(ix.inFolder('walls')).toEqual([]);
});
