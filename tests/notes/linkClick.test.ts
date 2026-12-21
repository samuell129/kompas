// A tap on a web link in a note opens it, also while editing (owner, 21 Dec: "websites in notes are not
// clickable" — Ctrl+click was needed, and a phone has no Ctrl). A link to a note still needs Ctrl while editing.
import { opensOnClick } from '../../src/notes/rich/linkClick';

test('a plain click on a web link opens it, editing or not', () => {
  expect(opensOnClick('https://recepty.cz/livance', { editable: true, modifier: false })).toBe(true);
  expect(opensOnClick('http://a.cz', { editable: false, modifier: false })).toBe(true);
});

test('a note link opens on a plain click only when reading; while editing it takes Ctrl or Cmd', () => {
  expect(opensOnClick('note:01ABC', { editable: true, modifier: false })).toBe(false);
  expect(opensOnClick('note:01ABC', { editable: true, modifier: true })).toBe(true);
  expect(opensOnClick('note:01ABC', { editable: false, modifier: false })).toBe(true);
});
