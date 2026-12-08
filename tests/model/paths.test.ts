import { isFixedPath } from '../../src/model/paths';

test.each([
  ['days/2026-12-08.md', true],
  ['Days/2026-12-08.MD', true],
  ['.kompas/settings.md', true],
  ['days/notes.md', false],
  ['notes/2026-12-08.md', false],
  ['days/2026-12-08-2.md', false],
  ['days/sub/2026-12-08.md', false],
  ['.kompas/sub/x.md', false],
  ['.kompas/settings (conflict iphone 2026-12-08 0900).md', false],
  ['days/2026-12-08 (conflict iphone 2026-12-08 0900).md', false],
])('isFixedPath(%s) = %s', (p, want) => expect(isFixedPath(p)).toBe(want));
