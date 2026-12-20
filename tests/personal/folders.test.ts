// Folders in Personal (owner 20 Dec, docs/mockups/folders.png): you make them; any can be Private.
import {
  DEFAULT_FOLDERS,
  FOLDER_COLORS,
  addFolder,
  folderOf,
  folderTags,
  moveFolder,
  readFolders,
  removeFolder,
  renameFolder,
  setFolderColor,
  setFolderPrivate,
  setFolderTags,
} from '../../src/personal/folders';
import { readSettings } from '../../src/settings/sharedSettings';

test('six starting folders; ID, Important and Conversations private', () => {
  expect(DEFAULT_FOLDERS.map((f) => f.name)).toEqual(['Growth', 'Important', 'Wishes', 'Conversations', 'Thoughts', 'ID']);
  expect(DEFAULT_FOLDERS.filter((f) => f.private).map((f) => f.id)).toEqual(['important', 'conversations', 'id']);
  expect(readSettings(null).personalFolders).toEqual(DEFAULT_FOLDERS);
});

test('readFolders keeps good folders, drops broken ones, and falls back to the defaults when not a list', () => {
  expect(readFolders(undefined)).toEqual(DEFAULT_FOLDERS);
  expect(readFolders('x')).toEqual(DEFAULT_FOLDERS);
  expect(readFolders([{ id: 'a', name: 'A', color: '#fff' }, { id: 3 }, { name: 'no id' }])).toEqual([
    { id: 'a', name: 'A', color: '#fff', private: false },
  ]);
  expect(readFolders([])).toEqual([]);
});

test('addFolder: trimmed name, a new id from the name, never the same as another', () => {
  const one = addFolder([], '  Health records ', FOLDER_COLORS[2], true);
  expect(one).toEqual([{ id: 'health-records', name: 'Health records', color: FOLDER_COLORS[2], private: true }]);
  const two = addFolder(one, 'Health records', FOLDER_COLORS[0], false);
  expect(two[1].id).toBe('health-records-2');
  expect(addFolder([], 'Přání', FOLDER_COLORS[0], false)[0].id).toBe('prani');
  expect(addFolder([], '   ', FOLDER_COLORS[0], false)).toEqual([]);
  expect(addFolder([], '!!!', FOLDER_COLORS[0], false)[0].id).toMatch(/^folder/);
});

test('rename, colour, private, move and remove change only the one folder', () => {
  let l = DEFAULT_FOLDERS;
  l = renameFolder(l, 'wishes', ' Dreams ');
  expect(folderOf(l, 'wishes')?.name).toBe('Dreams');
  expect(renameFolder(l, 'wishes', '  ')).toBe(l);
  l = setFolderColor(l, 'growth', '#123456');
  expect(folderOf(l, 'growth')?.color).toBe('#123456');
  l = setFolderPrivate(l, 'thoughts', true);
  expect(folderOf(l, 'thoughts')?.private).toBe(true);
  expect(
    moveFolder(l, 'important', -1)
      .map((f) => f.id)
      .slice(0, 2),
  ).toEqual(['important', 'growth']);
  expect(moveFolder(l, 'growth', -1)).toBe(l);
  expect(moveFolder(l, 'id', 1)).toBe(l);
  expect(removeFolder(l, 'id').map((f) => f.id)).not.toContain('id');
});

const F = (id: string, tags?: string[]) => ({ id, name: id, color: '#fff', private: false, ...(tags ? { tags } : {}) });

test("a folder's tag chips: its own starting tags (Growth's by default) first, then the tags its notes use", () => {
  expect(folderTags(F('growth'), [])).toEqual(['lessons', 'skills', 'reading', 'character']);
  expect(folderTags(F('growth'), [['reading', 'habits'], ['books']])).toEqual([
    'lessons',
    'skills',
    'reading',
    'character',
    'books',
    'habits',
  ]);
  expect(folderTags(F('wishes'), [['travel'], ['home', 'travel']])).toEqual(['home', 'travel']);
  expect(folderTags(F('recipes', ['quick', 'try-soon']), [['breakfast']])).toEqual(['quick', 'try-soon', 'breakfast']);
  expect(folderTags(F('growth', []), [])).toEqual([]);
});

test("setFolderTags: cleaned, unique; readFolders keeps a folder's tags", () => {
  expect(setFolderTags([F('r')], 'r', ['#Quick', 'quick', ' try soon '])[0].tags).toEqual(['quick', 'try-soon']);
  expect(readFolders([{ id: 'r', name: 'R', color: '#fff', tags: ['a', 3] }])[0].tags).toEqual(['a']);
  expect(readFolders([{ id: 'r', name: 'R', color: '#fff' }])[0]).not.toHaveProperty('tags');
});
