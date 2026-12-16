// Your own sections inside a Health & Fitness section (plan 2026-12-16-health-sections, Task 1).
import { createMemoryStore } from '../../src/store';
import { createSettingsService, readSettings } from '../../src/settings/sharedSettings';
import { addGroup, deleteGroup, groupKey, groupsOf, moveGroup, renameGroup, type NoteGroups } from '../../src/notes/noteGroups';

const K = groupKey('health', 'health');

test('the key joins the collection and the section', () => {
  expect(K).toBe('health/health');
});

test('no sections, or a broken field, reads as none', () => {
  expect(readSettings(null).noteGroups).toEqual({});
  expect(readSettings({ noteGroups: 'x' }).noteGroups).toEqual({});
  expect(readSettings({ noteGroups: { [K]: [{ id: 1 }] } }).noteGroups).toEqual({});
  expect(groupsOf(readSettings(null), K)).toEqual([]);
});

test('add puts the new section last; an empty name adds nothing', () => {
  let g: NoteGroups = {};
  g = addGroup(g, K, ' Blood tests ', 'a');
  g = addGroup(g, K, 'Teeth', 'b');
  g = addGroup(g, K, '   ', 'c');
  expect(g[K]).toEqual([
    { id: 'a', name: 'Blood tests' },
    { id: 'b', name: 'Teeth' },
  ]);
});

test('rename keeps the id; move swaps with the neighbour and stops at the ends', () => {
  let g: NoteGroups = {
    [K]: [
      { id: 'a', name: 'A' },
      { id: 'b', name: 'B' },
      { id: 'c', name: 'C' },
    ],
  };
  g = renameGroup(g, K, 'b', 'Bee');
  expect(g[K][1]).toEqual({ id: 'b', name: 'Bee' });
  g = moveGroup(g, K, 'c', -1);
  expect(g[K].map((x) => x.id)).toEqual(['a', 'c', 'b']);
  g = moveGroup(g, K, 'a', -1);
  expect(g[K].map((x) => x.id)).toEqual(['a', 'c', 'b']);
  g = moveGroup(g, K, 'b', 1);
  expect(g[K].map((x) => x.id)).toEqual(['a', 'c', 'b']);
});

test('delete removes only that section', () => {
  const g = deleteGroup(
    {
      [K]: [
        { id: 'a', name: 'A' },
        { id: 'b', name: 'B' },
      ],
      'health/fitness': [{ id: 'z', name: 'Z' }],
    },
    K,
    'a',
  );
  expect(g).toEqual({ [K]: [{ id: 'b', name: 'B' }], 'health/fitness': [{ id: 'z', name: 'Z' }] });
});

test('sections round-trip through the synced settings file', async () => {
  const s = createSettingsService(createMemoryStore());
  await s.update((now) => ({ noteGroups: addGroup(now.noteGroups, K, 'Eyes', 'e') }));
  await s.update((now) => ({ noteGroups: addGroup(now.noteGroups, 'health/fitness', 'Plans', 'p') }));
  const got = await s.get();
  expect(groupsOf(got, K)).toEqual([{ id: 'e', name: 'Eyes' }]);
  expect(groupsOf(got, 'health/fitness')).toEqual([{ id: 'p', name: 'Plans' }]);
});
