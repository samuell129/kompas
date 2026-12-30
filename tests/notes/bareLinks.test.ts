// A web address typed or pasted into a note is a link at once, not only after the note is opened again
// (owner, 30 Dec), and it is the same link the note gives when it is read from its Markdown.
import { history, undo } from 'prosemirror-history';
import { EditorState, TextSelection, type Transaction } from 'prosemirror-state';
import { bareLinks, relink } from '../../src/notes/rich/bareLinks';
import { parseMarkdown, serializeDoc } from '../../src/notes/rich/markdownDoc';

function open(md: string) {
  const parsed = parseMarkdown(md);
  let state = EditorState.create({ doc: parsed.doc, plugins: [history(), bareLinks()] });
  const links = (doc = state.doc) => {
    const out: string[] = [];
    doc.descendants((n) => {
      const m = n.marks.find((x) => x.type.name === 'link');
      if (m) out.push(`${n.text} -> ${m.attrs.href}`);
    });
    return out;
  };
  const api = {
    apply: (tr: Transaction) => void (state = state.apply(tr)),
    state: () => state,
    at: (word: string) => {
      let pos = -1;
      state.doc.descendants((n, p) => {
        if (pos < 0 && n.isText && n.text!.includes(word)) pos = p + n.text!.indexOf(word);
      });
      return pos;
    },
    cursor: (pos: number) => api.apply(state.tr.setSelection(TextSelection.create(state.doc, pos))),
    type: (text: string) => {
      for (const c of text) api.apply(state.tr.insertText(c));
    },
    links,
    md: () => serializeDoc(state.doc, parsed),
    /** The links after the note is closed and opened again. */
    reopened: () => links(parseMarkdown(api.md()).doc),
  };
  return api;
}

test('an address typed letter by letter is a link at once, and what follows it is plain text', () => {
  const n = open('See \n\nend\n');
  n.cursor(n.at('See') + 3);
  n.type(' https://recepty.cz/livance_a*b?q=1&c=2. Good');
  expect(n.links()).toEqual(['https://recepty.cz/livance_a*b?q=1&c=2 -> https://recepty.cz/livance_a*b?q=1&c=2']);
  expect(n.md()).toBe('See https://recepty.cz/livance_a*b?q=1&c=2. Good\n\nend\n');
  expect(n.reopened()).toEqual(n.links());
});

test('a pasted text with two addresses makes both links', () => {
  const n = open('Links\n');
  n.cursor(n.at('Links') + 5);
  n.apply(n.state().tr.insertText(': https://a.cz and http://b.cz/x'));
  expect(n.links()).toEqual(['https://a.cz -> https://a.cz', 'http://b.cz/x -> http://b.cz/x']);
  expect(n.reopened()).toEqual(n.links());
});

test('changing an address changes where it goes; breaking it takes the link off', () => {
  const n = open('Go https://a.cz/one now\n');
  const at = n.at('one');
  expect(at).toBeGreaterThan(0);
  n.apply(n.state().tr.insertText('two', at, at + 3));
  expect(n.links()).toEqual(['https://a.cz/two -> https://a.cz/two']);
  const start = n.at('https');
  n.apply(n.state().tr.delete(start, start + 8));
  expect(n.links()).toEqual([]);
});

test('named links, note links, code and other paragraphs are left as they are', () => {
  const md = 'A [shop](https://shop.cz) and [Plan](note:01ABC) `https://code.cz` x\n\nhttps\\://plain.cz\n\n```\nhttps://block.cz\n```\n';
  const n = open(md);
  const before = n.links();
  n.cursor(n.at(' x') + 2);
  n.type('y');
  expect(n.links()).toEqual(before);
  expect(n.md()).toBe(md.replace(' x\n', ' xy\n'));
});

test('bold or colour chosen before typing stays chosen, and undo takes the address away in one go', () => {
  const n = open('Note\n');
  n.cursor(n.at('Note') + 4);
  n.apply(n.state().tr.insertText(' https://a.cz'));
  undo(n.state(), n.apply);
  expect(n.md()).toBe('Note\n');
  const strong = n.state().schema.marks.strong.create();
  n.apply(n.state().tr.insertText(' https://b.cz').setStoredMarks([strong]));
  expect(n.links()).toHaveLength(1);
  expect(n.state().storedMarks).toEqual([strong]);
});

test('while the keyboard is still composing nothing changes; the link comes when it is done', () => {
  const n = open('Note\n');
  n.cursor(n.at('Note') + 4);
  n.apply(n.state().tr.insertText(' https://a.cz').setMeta('composition', 1));
  expect(n.links()).toEqual([]);
  n.apply(relink(n.state()));
  expect(n.links()).toEqual(['https://a.cz -> https://a.cz']);
});

test('an address that starts with www. is a link too, saved as it was typed (owner, 30 Dec)', () => {
  const n = open('See\n');
  n.cursor(n.at('See') + 3);
  n.type(' www.recepty.cz/a_b*c?q=1, Www.b.cz. (www.c.co.uk) https://www.d.cz');
  expect(n.links()).toEqual([
    'www.recepty.cz/a_b*c?q=1 -> https://www.recepty.cz/a_b*c?q=1',
    'Www.b.cz -> https://Www.b.cz',
    'www.c.co.uk -> https://www.c.co.uk',
    'https://www.d.cz -> https://www.d.cz',
  ]);
  expect(n.md()).toBe('See www.recepty.cz/a_b*c?q=1, Www.b.cz. (www.c.co.uk) https://www.d.cz\n');
  expect(n.reopened()).toEqual(n.links());
});

test('www. alone, a file name and an address without www. stay plain text', () => {
  const n = open('See\n');
  n.cursor(n.at('See') + 3);
  n.type(' www. www.a awww.b.cz notes.md recepty.cz me@www.cz me@www.a.cz');
  expect(n.links()).toEqual([]);
  expect(n.reopened()).toEqual([]);
});
