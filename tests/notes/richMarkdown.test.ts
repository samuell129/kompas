// Rich text in notes (option C, owner 18 Dec): the note stays a Markdown file. Parsing it into the rich
// editor and writing it back must never change a block nobody edited, and must keep Kompas's own marks.
import { parseMarkdown, serializeDoc } from '../../src/notes/rich/markdownDoc';
import { richSchema } from '../../src/notes/rich/schema';

const NOTE = [
  '# Trip to Vienna',
  'Book the train by **Friday**. Ask [Packing list](note:abc123) first.',
  '',
  '',
  '* one',
  '* two with __bold__',
  '',
  '1) first',
  '2) second',
  '',
  '- [ ] buy tickets',
  '- [x] pack',
  '',
  '> [!note]',
  '> Passports!',
  '',
  'Hotel near the ==Ringstrasse==, <span style="color:#FF6B6B">red</span> and <mark style="background:#34C75959">green</mark>.',
  '',
  '```js',
  'const a = 1;',
  '```',
  '',
  '---',
  '',
  '| Day | Plan |',
  '| --- | --- |',
  '| Mon | Museum |',
  '',
  '<div align="center">raw html</div>',
  '',
  'A [ref link][r] here.',
  '',
  '[r]: https://example.com',
  '',
  '![map](https://example.com/map.png)',
  'Last line  ',
  'after a hard break ~~gone~~',
  '',
].join('\n');

const edit = (md: string, find: string, replace: string) => {
  const parsed = parseMarkdown(md);
  let at = -1;
  parsed.doc.descendants((n, pos) => {
    if (at < 0 && n.isText && n.text!.includes(find)) at = pos + n.text!.indexOf(find);
    return at < 0;
  });
  if (at < 0) throw new Error(`no text ${find}`);
  const tr = parsed.doc.type.schema.text(replace);
  const doc = parsed.doc.replace(
    at,
    at + find.length,
    new (require('prosemirror-model').Slice)(require('prosemirror-model').Fragment.from(tr), 0, 0),
  );
  return serializeDoc(doc, parsed);
};

test('a note nobody edited comes back byte for byte, every kind of block included', () => {
  const parsed = parseMarkdown(NOTE);
  expect(serializeDoc(parsed.doc, parsed)).toBe(NOTE);
});

test('leading blank lines, no trailing newline and an empty note survive', () => {
  for (const md of ['\n\nHello', 'Hello', '', '\n', 'a\n\n\n\nb\n\n']) {
    const parsed = parseMarkdown(md);
    expect(serializeDoc(parsed.doc, parsed)).toBe(md);
  }
});

test('editing one word rewrites only that block; the rest keeps its exact spelling', () => {
  const out2 = edit(NOTE, 'Passports!', 'Passports and tickets!');
  expect(out2).toBe(NOTE.replace('> Passports!', '> Passports and tickets!'));
  const out3 = edit(NOTE, 'two with ', 'two, with ');
  // Only the edited list is rewritten (in the editor's spelling); the other lists are untouched.
  expect(out3.split('\n').slice(0, 4)).toEqual(NOTE.split('\n').slice(0, 4));
  expect(out3).toContain('1) first\n2) second');
  expect(out3).toContain('- [ ] buy tickets\n- [x] pack');
  expect(out3).toContain('two, with **bold**');
});

test("Kompas's own marks are written back in Kompas's spelling", () => {
  const out = edit(NOTE, 'Hotel near', 'Hotel close to');
  expect(out).toContain(
    'Hotel close to the ==Ringstrasse==, <span style="color:#FF6B6B">red</span> and <mark style="background:#34C75959">green</mark>.',
  );
  const out2 = edit(NOTE, 'Book the', 'Buy the');
  expect(out2).toContain('Buy the train by **Friday**. Ask [Packing list](note:abc123) first.');
});

test('a callout keeps its [!note] when its text is edited (no escaping of plain brackets)', () => {
  const out = edit('> [!note]\n> Passports!\n', 'Passports', 'Visas');
  expect(out).toBe('> [!note]\n> Visas!\n');
});

test('typed characters that would turn into formatting are escaped', () => {
  const out = edit('Hello\n', 'Hello', 'a *star* and ==eq== and <span> and [x](y)');
  expect(out).toBe('a \\*star\\* and \\==eq\\== and \\<span> and \\[x](y)\n');
  expect(serializeDoc(parseMarkdown(out).doc, parseMarkdown(out))).toBe(out);
});

test('tables, raw HTML and link definitions become raw blocks that keep their text', () => {
  const parsed = parseMarkdown(NOTE);
  const raws: string[] = [];
  parsed.doc.forEach((n) => {
    if (n.type.name === 'raw_block') raws.push(n.attrs.text);
  });
  expect(raws).toEqual(expect.arrayContaining(['| Day | Plan |\n| --- | --- |\n| Mon | Museum |', '<div align="center">raw html</div>']));
  expect(raws.some((r) => r.includes('[r]: https://example.com'))).toBe(true);
});

test('task list items carry their tick; marks become rich marks', () => {
  const parsed = parseMarkdown('- [ ] a\n- [x] b\n\n==hi== <span style="color:#FF6B6B">r</span>\n');
  const items: (boolean | null)[] = [];
  const marks = new Set<string>();
  parsed.doc.descendants((n) => {
    if (n.type.name === 'list_item') items.push(n.attrs.checked);
    n.marks.forEach((m) => marks.add(m.type.name));
  });
  expect(items).toEqual([false, true]);
  expect([...marks].sort()).toEqual(['highlight', 'text_color']);
});

test('a document built in the editor serializes to plain Markdown', () => {
  const s = richSchema;
  const doc = s.node('doc', null, [
    s.node('heading', { level: 2 }, [s.text('Plan')]),
    s.node('paragraph', null, [s.text('bold', [s.mark('strong')]), s.text(' and '), s.text('hl', [s.mark('highlight')])]),
    s.node('bullet_list', { tight: true }, [
      s.node('list_item', { checked: false }, [s.node('paragraph', null, [s.text('todo')])]),
      s.node('list_item', { checked: null }, [s.node('paragraph', null, [s.text('plain')])]),
    ]),
    s.node('blockquote', null, [s.node('paragraph', null, [s.text('[!note]')])]),
  ]);
  expect(serializeDoc(doc, parseMarkdown(''))).toBe('## Plan\n\n**bold** and ==hl==\n\n- [ ] todo\n- plain\n\n> [!note]');
});

test('a bare web address in a note is a link you can tap, and is saved back bare (owner, 20 Dec)', () => {
  const md = 'Recept na https://recepty.cz/livance je dobrý.\n';
  const parsed = parseMarkdown(md);
  const hrefs: string[] = [];
  parsed.doc.descendants((n) => {
    for (const m of n.marks) if (m.type.name === 'link') hrefs.push(m.attrs.href);
  });
  expect(hrefs).toEqual(['https://recepty.cz/livance']);
  expect(serializeDoc(parsed.doc, parsed)).toBe(md);
  expect(edit(md, 'dobrý', 'skvělý')).toBe('Recept na https://recepty.cz/livance je skvělý.\n');
  const odd = 'Viz https://a.cz/x_y*z?q=1&b=2 teď.\n';
  expect(edit(odd, 'teď', 'zítra')).toBe('Viz https://a.cz/x_y*z?q=1&b=2 zítra.\n');
});

test('only full addresses become links: plain words with dots stay text', () => {
  const parsed = parseMarkdown('Soubor notes.md a example.com zůstávají.\n');
  let links = 0;
  parsed.doc.descendants((n) => {
    if (n.marks.some((m) => m.type.name === 'link')) links++;
  });
  expect(links).toBe(0);
});

test('an empty to-do is a box, not the text "[ ]", and is written back as it was', () => {
  const text = '## Packing list\n\n- [ ] \n- [x]\n- [ ]\ttab';
  const parsed = parseMarkdown(text);
  const items: [boolean | null, string][] = [];
  parsed.doc.descendants((n) => {
    if (n.type.name === 'list_item') items.push([n.attrs.checked, n.textContent]);
  });
  expect(items.slice(0, 2)).toEqual([
    [false, ''],
    [true, ''],
  ]);
  expect(serializeDoc(parsed.doc, parsed)).toBe(text);
});
