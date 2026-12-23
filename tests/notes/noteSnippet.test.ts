import { textAfterTitle } from '../../src/notes/noteSnippet';

test.each([
  ['# Kitchen\n\nThe **electricians** come back', 'The electricians come back'],
  ['# List\n- [ ] Oak [shop](https://example.com)', 'Oak shop'],
  ['# Rule\n---\n> ==quoted==', 'quoted'],
  ['Only a title', ''],
  ['', ''],
  ['# T\n5 < 6 and a_b', '5 < 6 and a_b'],
])('%j reads as %j', (body, line) => expect(textAfterTitle(body)).toBe(line));

test('a long line is cut', () => expect(textAfterTitle(`# T\n${'word '.repeat(40)}`)).toMatch(/^.{85,91}…$/));
