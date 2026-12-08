import { fieldDiff } from '../../src/sync/fieldDiff';

const doc = (fm: string, body = '') => `---\n${fm}\n---\n${body}`;

test('fieldDiff lists weight 80 vs 81 and ignores updated and conflictOf', () => {
  const current = doc('id: A\ntype: day\ncreated: 2026-12-08T08:00:00Z\nupdated: 2026-12-08T09:00:00Z\nweight: 80\nhabit-bible: true');
  const copy = doc('id: B\ntype: day\ncreated: 2026-12-08T08:00:00Z\nupdated: 2026-12-08T09:30:00Z\nconflictOf: A\nweight: 81\nhabit-bible: true');
  expect(fieldDiff(current, copy)).toEqual([{ key: 'weight', current: 80, copy: 81 }]);
});

test('a field on one side only is listed with undefined on the other', () => {
  expect(fieldDiff(doc('type: day\nsleep: 7'), doc('type: day\nsteps: 9000'))).toEqual([
    { key: 'sleep', current: 7, copy: undefined },
    { key: 'steps', current: undefined, copy: 9000 },
  ]);
});

test('lists compare by value; text without frontmatter has no fields', () => {
  expect(fieldDiff(doc('habits:\n  - a\n  - b'), doc('habits:\n  - a\n  - b'))).toEqual([]);
  expect(fieldDiff('plain', 'plain too')).toEqual([]);
});
