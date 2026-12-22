import { createMemoryStore } from '../../src/store';
import { parseNote } from '../../src/model/note';
import { createTemplates, fromTemplate, STARTERS, templateName, templatesOf } from '../../src/notes/templates';
import { createFileIndex } from '../../src/data/fileIndex';

const setUp = () => {
  const store = createMemoryStore();
  return { store, t: createTemplates(store, () => new Date(2026, 11, 22, 9)) };
};
const files = async (store: ReturnType<typeof createMemoryStore>) =>
  (await store.getAll()).filter((r) => !r.deleted && r.path.startsWith('templates/')).map((r) => ({ ...r, note: parseNote(r.content) }));

test('a note from a template has its outline, and the day in its title', () => {
  expect(fromTemplate({ body: '# Meeting\n\n## Who was there\n' }, new Date(2026, 11, 5))).toBe('# Meeting 5 Dec\n\n## Who was there\n');
  expect(fromTemplate({ body: 'Plain title\n\ntext' }, new Date(2026, 11, 5))).toBe('# Plain title 5 Dec\n\ntext');
  expect(fromTemplate({ body: '' }, new Date(2026, 11, 5))).toBe('');
});

test('the name is the title without the day a note got from its template', () => {
  expect(templateName('# Meeting 22 Dec\n\ntext')).toBe('Meeting');
  expect(templateName('# Trip 3 Jan 2027')).toBe('Trip');
  expect(templateName('# Plan for 2027')).toBe('Plan for 2027');
  expect(templateName('')).toBe('Untitled');
});

test('saving a note as a template keeps the starters, unticks boxes and starts with its name', async () => {
  const { store, t } = setUp();
  await t.save('# Weekly planning 22 Dec\n\n- [x] Post\n- [ ] Bins\n', ['plan']);
  const all = await files(store);
  expect(all).toHaveLength(STARTERS.length + 1);
  const mine = all.find((f) => f.path === 'templates/weekly-planning.md')!;
  expect(mine.note).toMatchObject({ type: 'template', tags: ['plan'], body: '# Weekly planning\n\n- [ ] Post\n- [ ] Bins\n' });
});

test('the same name again replaces that template; Undo gives the old one back', async () => {
  const { store, t } = setUp();
  await t.save('# Weekly planning\n\nold', []);
  const undo = await t.save('# weekly planning 22 Dec\n\nnew', []);
  const mine = async () => (await files(store)).filter((f) => f.path.startsWith('templates/weekly')).map((f) => f.note.body);
  expect(await mine()).toEqual(['# weekly planning\n\nnew']);
  await undo();
  expect(await mine()).toEqual(['# Weekly planning\n\nold']);
});

test('Undo of a new template takes it away', async () => {
  const { store, t } = setUp();
  const undo = await t.save('# Weekly planning', []);
  await undo();
  expect((await files(store)).map((f) => f.path)).not.toContain('templates/weekly-planning.md');
});

test('two devices that start their own list make the same files', async () => {
  const a = setUp();
  const b = setUp();
  await a.t.start();
  await a.t.start();
  await b.t.start();
  const text = async (x: typeof a) => (await files(x.store)).map((f) => [f.path, f.content]).sort();
  expect(await text(a)).toEqual(await text(b));
  expect(await text(a)).toHaveLength(STARTERS.length);
});

test('the list: starters until there is an own list, then its files in their order', async () => {
  const { store, t } = setUp();
  const index = createFileIndex(store);
  await index.ready();
  expect(templatesOf([], false).map((x) => x.name)).toEqual(['Meeting', 'Bible study', 'Trip', 'Book notes']);
  expect(templatesOf([], true)).toEqual([]);
  await t.start();
  await index.ready();
  const list = () => templatesOf(createIndexEntries(), true);
  const createIndexEntries = () => index.inFolder('templates');
  await new Promise((r) => setTimeout(r, 50));
  const first = list();
  expect(first.map((x) => x.name)).toEqual(['Meeting', 'Bible study', 'Trip', 'Book notes']);
  await t.reorder([first[2], first[0], first[1], first[3]].map((x) => x.localId!));
  await new Promise((r) => setTimeout(r, 50));
  expect(list().map((x) => x.name)).toEqual(['Trip', 'Meeting', 'Bible study', 'Book notes']);
});
