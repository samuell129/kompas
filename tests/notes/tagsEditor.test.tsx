// Settings › Tags: every tag with its count; rename one (merging into an existing tag) or delete it.
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { parseNote } from '../../src/model/note';
import { NotesProvider } from '../../src/notes/NotesContext';
import { createNotesService } from '../../src/notes/notesService';
import { TagsEditor } from '../../src/settings/TagsEditor';
import { createMemoryStore } from '../../src/store';

jest.mock('../../src/ui/confirm', () => ({
  confirmAction: (_t: string, _m: string, _l: string, ok: () => void) => ok(),
}));

async function open(tagLists: string[][]) {
  const store = createMemoryStore();
  const service = createNotesService(store, 'pc');
  const ids: string[] = [];
  for (const tags of tagLists) {
    const r = await service.createNote();
    await service.setTags(r.localId, tags);
    ids.push(r.localId);
  }
  await render(
    <NotesProvider value={{ store, service }}>
      <TagsEditor />
    </NotesProvider>,
  );
  const tagsOf = async (i: number) => parseNote((await store.get(ids[i]))!.content).tags;
  return { tagsOf };
}

test('no tags yet says how to add one', async () => {
  await open([]);
  expect(await screen.findByText('No tags yet. Add them under a note’s title with + Tag.')).toBeTruthy();
});

test('lists tags with counts; rename changes every note; delete takes it out', async () => {
  const { tagsOf } = await open([['recipe', 'soup'], ['recipe']]);
  expect(await screen.findByLabelText('recipe, 2 notes')).toBeTruthy();
  expect(screen.getByLabelText('soup, 1 note')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Rename recipe' }));
  await fireEvent.changeText(screen.getByLabelText('New name for recipe'), 'Cooking');
  await fireEvent(screen.getByLabelText('New name for recipe'), 'submitEditing');
  await waitFor(async () => expect(await tagsOf(1)).toEqual(['cooking']));
  expect(await tagsOf(0)).toEqual(['cooking', 'soup']);
  await fireEvent.press(await screen.findByRole('button', { name: 'Delete tag soup' }));
  await waitFor(async () => expect(await tagsOf(0)).toEqual(['cooking']));
});
