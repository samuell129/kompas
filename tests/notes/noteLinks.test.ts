// Links between notes (owner's pick A, 17 Dec, docs/mockups/note-links.png): typed with [[, saved as a
// plain Markdown link to the note's id, so a rename never breaks it.
import { insertLink, linkedFrom, linkQuery, linksIn, linkText, resolveLinks, retitleLinks } from '../../src/notes/noteLinks';

test('a link is a Markdown link to note:<id>; brackets in a title are left out', () => {
  expect(linkText('Morning routine', '01ABC')).toBe('[Morning routine](note:01ABC)');
  expect(linkText('Plan [draft]', '01ABC')).toBe('[Plan draft](note:01ABC)');
});

test('linksIn finds every link with its id', () => {
  expect(linksIn('See [A](note:01A) and [B](note:01B), not [web](https://x.cz).')).toEqual([
    { title: 'A', id: '01A' },
    { title: 'B', id: '01B' },
  ]);
});

test('[[ before the cursor starts a link; the words after it are the search', () => {
  expect(linkQuery('Start with the [[morn', 21)).toEqual({ start: 15, query: 'morn' });
  expect(linkQuery('Start [[', 8)).toEqual({ start: 6, query: '' });
  // Closed, on another line, or no [[ at all: no list.
  expect(linkQuery('a [[b]] c', 9)).toBeNull();
  expect(linkQuery('a [[b\nc', 7)).toBeNull();
  expect(linkQuery('plain text', 10)).toBeNull();
});

test('picking a note replaces [[query with the link and puts the cursor after it', () => {
  const text = 'Start with the [[morn and go';
  expect(insertLink(text, 15, 21, 'Morning routine', '01M')).toEqual({
    text: 'Start with the [Morning routine](note:01M) and go',
    cursor: 42,
  });
});

test("preview shows each link under the note's current name; a deleted note is struck through", () => {
  const titles: Record<string, string> = { '01M': 'Morning routine (new)' };
  expect(resolveLinks('With [Morning routine](note:01M) and [Old](note:01X).', (id) => titles[id] ?? null)).toBe(
    'With [Morning routine (new)](note:01M) and ~~Old~~.',
  );
});

test("the rich editor shows each link under the note's current name; a link to a deleted note is kept as it is", () => {
  const titles: Record<string, string> = { '01M': 'Morning routine (new)' };
  expect(retitleLinks('With [Morning routine](note:01M) and [Old](note:01X).', (id) => titles[id] ?? null)).toBe(
    'With [Morning routine (new)](note:01M) and [Old](note:01X).',
  );
});

test('Linked from: the notes that link here, with the line around the link', () => {
  const notes = [
    { localId: 'a', id: '01A', title: 'Year goals', body: '# Year goals\nKeep the [Week plan](note:01W) every Sunday.' },
    { localId: 'w', id: '01W', title: 'Week plan', body: '# Week plan\nLinks to [itself](note:01W).' },
    { localId: 'b', id: null, title: 'Other', body: '# Other\nNothing here.' },
  ];
  expect(linkedFrom(notes, '01W')).toEqual([{ localId: 'a', title: 'Year goals', snippet: 'Keep the Week plan every Sunday.' }]);
  expect(linkedFrom(notes, null)).toEqual([]);
});
