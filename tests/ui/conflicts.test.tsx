import { render, screen, waitFor } from '@testing-library/react-native';
import { createMemoryStore } from '../../src/store';
import type { FileRecord } from '../../src/model/types';
import { createNotesService } from '../../src/notes/notesService';
import { NotesProvider } from '../../src/notes/NotesContext';
import ConflictsScreen from '../../app/conflicts';

const rec = (localId: string, path: string, content: string): FileRecord => ({
  localId, driveItemId: 'D' + localId, path, content, baseContent: content,
  remoteETag: 'e', remoteCTag: 'c', dirty: false, pendingRename: null, deleted: false,
});

test('the Conflicts screen shows the differing fields of a day conflict', async () => {
  const store = createMemoryStore();
  await store.put(rec('a', 'days/2026-12-08.md', '---\nid: A\ntype: day\nweight: 80\nhabit-bible: true\n---\n'));
  await store.put(
    rec('b', 'days/2026-12-08 (conflict pc1abc 2026-12-08 1432).md', '---\nid: B\ntype: day\nconflictOf: A\nweight: 81\nhabit-bible: true\n---\n'),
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
