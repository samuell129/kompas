// What stands beside a note (A3 Gallery, step 7).
import { checkboxes, editedText, noteFacts, notePlace } from '../../src/notes/noteFacts';
import type { IndexedNote } from '../../src/notes/noteIndex';

const settings = {
  personalFolders: [{ id: 'growth', name: 'Growth', color: '#FFCC00', private: false }],
  workFolders: [{ id: 'work-x', name: 'Offers', color: '#30B0C7', private: true }],
};

test('the place: a folder, a Health section, a collection, or none', () => {
  expect(notePlace({ folder: 'growth' }, settings)).toMatchObject({ name: 'Growth', href: '/folder/growth', color: '#FFCC00' });
  expect(notePlace({ folder: 'work-x' }, settings)).toMatchObject({ name: 'Offers', private: true });
  expect(notePlace({ collection: 'health', section: 'jidelnicek' }, settings)).toMatchObject({ name: 'Meal plan', href: '/section/jidelnicek' });
  expect(notePlace({ collection: 'health', section: 'gone' }, settings)).toMatchObject({ name: 'Health & Fitness', href: '/health' });
  expect(notePlace({ collection: 'money' }, settings)).toMatchObject({ name: 'Money', picture: 'MONEY.webp' });
  expect(notePlace({}, settings)).toBeNull();
  expect(notePlace({ folder: 'deleted', collection: 7 }, settings)).toBeNull();
});

test('checkboxes: any list, indented too; not in code, not a link in brackets', () => {
  const body = '- [x] a\n  - [ ] b\n1. [X] c\n* [ ]\n- [x](http://a) d\n[x] e\n```\n- [ ] f\n```\n- [ ] g';
  expect(checkboxes(body)).toEqual({ done: 2, all: 5 });
  expect(checkboxes('text')).toEqual({ done: 0, all: 0 });
  expect(checkboxes('- [x] a\r\n- [ ] b\r\n')).toEqual({ done: 1, all: 2 });
});

test('when it changed, by the calendar day', () => {
  const now = new Date(2026, 11, 22, 0, 30);
  const at = (...d: [number, number, number, number, number]) => editedText(new Date(...d).toISOString(), now);
  expect(editedText(now.toISOString(), now)).toBe('Edited just now');
  expect(at(2026, 11, 22, 0, 5)).toBe('Edited today at 00:05');
  expect(at(2026, 11, 21, 23, 50)).toBe('Edited yesterday');
  expect(at(2026, 11, 5, 12, 0)).toBe('Edited on 5 Dec');
  expect(at(2025, 11, 5, 12, 0)).toBe('Edited on 5 Dec 2025');
  expect(editedText('nonsense', now)).toBe('');
  expect(editedText(null, now)).toBe('');
});

test('the lines count the text as typed now and the notes that link here; what is nothing is left out', () => {
  const now = new Date(2026, 11, 22, 12, 0);
  const content = `---\nid: N1\ntype: note\nupdated: ${new Date(2026, 11, 21, 12).toISOString()}\n---\nold`;
  const index = [{ localId: 'b', id: 'N2', title: 'Offers', body: 'See [house](note:N1).', tags: [], place: '' }] as IndexedNote[];
  expect(noteFacts(content, '- [x] a\n- [ ] b', index, settings, now)).toEqual({
    place: null,
    lines: ['1 of 2 done', 'Edited yesterday', 'Linked from 1 note'],
  });
  expect(noteFacts('no header', 'x', [], settings, now).lines).toEqual([]);
});
