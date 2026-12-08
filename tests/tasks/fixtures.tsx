// Shared set-up for task and project screen tests: a memory store with tasks and projects made
// through the record service, rendered inside NotesProvider. Not a test file itself.
import type { ReactNode } from 'react';
import { render } from '@testing-library/react-native';
import { createMemoryStore } from '../../src/store';
import { createNotesService } from '../../src/notes/notesService';
import { NotesProvider } from '../../src/notes/NotesContext';
import { splitFrontmatter } from '../../src/model/note';
import { createRecordService, type RecordFields } from '../../src/records/records';
import { NewTaskProvider } from '../../src/tasks/NewTask';

export type Records = ReturnType<typeof createRecordService>;
export type MemoryStore = ReturnType<typeof createMemoryStore>;

export async function withRecords(seed: (r: Records, store: MemoryStore) => Promise<void>, ui: ReactNode) {
  const store = createMemoryStore();
  const records = createRecordService(store, () => new Date(2026, 11, 8, 9, 0));
  await seed(records, store);
  const service = createNotesService(store, 'pc');
  const view = await render((
    <NotesProvider value={{ store, service, records }}>
      <NewTaskProvider>{ui}</NewTaskProvider>
    </NotesProvider>
  ));
  return { store, records, service, view };
}

export const addTask = (r: Records, title: string, fields: RecordFields = {}) =>
  r.create('tasks', 'task', title, { title, status: 'open', ...fields });

/** The frontmatter of the live record with this id ({} when it is gone). */
export async function fieldsOf(store: MemoryStore, id: string): Promise<RecordFields> {
  const r = (await store.getAll()).find((x) => !x.deleted && splitFrontmatter(x.content)?.fields.id === id);
  return r ? splitFrontmatter(r.content)!.fields : {};
}
