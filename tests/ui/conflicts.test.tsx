import { render, screen, waitFor } from '@testing-library/react-native';
import { createMemoryStore } from '../../src/store';
import type { FileRecord } from '../../src/model/types';
import { createNotesService } from '../../src/notes/notesService';
import { NotesProvider } from '../../src/notes/NotesContext';
import ConflictsScreen from '../../app/conflicts';

const rec = (localId: string, path: string, content: string): FileRecord => ({
  localId,
  driveItemId: 'D' + localId,
  path,
  content,
  baseContent: content,
  remoteETag: 'e',
  remoteCTag: 'c',
  dirty: false,
  pendingRename: null,
  deleted: false,
});

test('the Conflicts screen shows the differing fields of a day conflict', async () => {
  const store = createMemoryStore();
  await store.put(rec('a', 'days/2026-12-08.md', '---\nid: A\ntype: day\nweight: 80\nhabit-bible: true\n---\n'));
  await store.put(
    rec(
      'b',
      'days/2026-12-08 (conflict pc1abc 2026-12-08 1432).md',
      '---\nid: B\ntype: day\nconflictOf: A\nweight: 81\nhabit-bible: true\n---\n',
    ),
  );
  await render(
    <NotesProvider value={{ store, service: createNotesService(store, 'pc') }}>
      <ConflictsScreen />
    </NotesProvider>,
  );
  await waitFor(() => expect(screen.getByText('weight: 80')).toBeTruthy());
  expect(screen.getByText('weight: 81')).toBeTruthy();
  expect(screen.queryByText(/habit-bible/)).toBeNull();
});

test('a day can’t be kept twice; a note can', async () => {
  const store = createMemoryStore();
  await store.put(rec('a', 'days/2026-12-08.md', '---\nid: A\ntype: day\nweight: 80\n---\n'));
  await store.put(
    rec('b', 'days/2026-12-08 (conflict pc1abc 2026-12-08 1432).md', '---\nid: B\ntype: day\nconflictOf: A\nweight: 81\n---\n'),
  );
  const view = await render(
    <NotesProvider value={{ store, service: createNotesService(store, 'pc') }}>
      <ConflictsScreen />
    </NotesProvider>,
  );
  await waitFor(() => expect(screen.getByText('weight: 81')).toBeTruthy());
  expect(screen.queryByText('Keep both')).toBeNull();
  await view.unmount();

  const other = createMemoryStore();
  await other.put(rec('a', 'notes/x.md', '---\nid: A\ntype: note\n---\none'));
  await other.put(rec('b', 'notes/x (conflict pc 2026-12-08 1432).md', '---\nid: B\ntype: note\nconflictOf: A\n---\ntwo'));
  await render(
    <NotesProvider value={{ store: other, service: createNotesService(other, 'pc') }}>
      <ConflictsScreen />
    </NotesProvider>,
  );
  expect(await screen.findByText('Keep both')).toBeTruthy();
});

test('fields that merged since are not shown as a difference', async () => {
  const store = createMemoryStore();
  await store.put(rec('a', 'days/2026-12-08.md', '---\nid: A\ntype: day\nweight: 80\nsleep: 7\n---\n'));
  await store.put(
    rec(
      'b',
      'days/2026-12-08 (conflict pc1abc 2026-12-08 1432).md',
      '---\nid: B\ntype: day\nconflictOf: A\nconflictFields: [weight]\nweight: 81\n---\n',
    ),
  );
  await render(
    <NotesProvider value={{ store, service: createNotesService(store, 'pc') }}>
      <ConflictsScreen />
    </NotesProvider>,
  );
  await waitFor(() => expect(screen.getByText('weight: 81')).toBeTruthy());
  expect(screen.queryByText(/sleep|conflictFields/)).toBeNull();
});
