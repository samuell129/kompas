import { apply, clearFormat, insertBlock, lineStyleAt, setLineStyle, toggleWrap, webLink } from '../../src/notes/mdFormat';

// Runs an edit and shows the result with the selection marked as [ and ].
const run = (
  text: string,
  start: number,
  end: number,
  edit: (t: string, s: { start: number; end: number }) => ReturnType<typeof toggleWrap>,
) => {
  const e = edit(text, { start, end });
  const out = apply(text, e);
  return out.slice(0, e.sel.start) + '[' + out.slice(e.sel.start, e.sel.end) + ']' + out.slice(e.sel.end);
};

describe('toggleWrap', () => {
  test('wraps the selection and keeps it selected', () => {
    expect(run('one two three', 4, 7, (t, s) => toggleWrap(t, s, '**'))).toBe('one **[two]** three');
  });
  test('takes the marks off when they are around the selection', () => {
    expect(run('one **two** three', 6, 9, (t, s) => toggleWrap(t, s, '**'))).toBe('one [two] three');
  });
  test('takes the marks off when they are inside the selection', () => {
    expect(run('one ~~two~~ three', 4, 11, (t, s) => toggleWrap(t, s, '~~'))).toBe('one [two] three');
  });
  test('with nothing selected, puts both marks and the cursor between them', () => {
    expect(run('ab', 1, 1, (t, s) => toggleWrap(t, s, '**'))).toBe('a**[]**b');
  });
  test('italic inside bold adds a star; italic text loses its star', () => {
    expect(run('**two**', 2, 5, (t, s) => toggleWrap(t, s, '*'))).toBe('***[two]***');
    expect(run('*two*', 1, 4, (t, s) => toggleWrap(t, s, '*'))).toBe('[two]');
  });
});

describe('line styles', () => {
  test('heading replaces an earlier heading on the line', () => {
    expect(run('# Title\n### Old\nbody', 13, 13, (t, s) => setLineStyle(t, s, 'h2'))).toBe('# Title\n## O[]ld\nbody');
  });
  test('a list goes on every selected line, numbers counting up', () => {
    const e = setLineStyle('a\nb\nc', { start: 0, end: 5 }, 'number');
    expect(apply('a\nb\nc', e)).toBe('1. a\n2. b\n3. c');
    const b = setLineStyle('- a\n- b', { start: 0, end: 7 }, 'task');
    expect(apply('- a\n- b', b)).toBe('- [ ] a\n- [ ] b');
  });
  test('picking the style a line already has turns it back into body text', () => {
    expect(apply('> said', setLineStyle('> said', { start: 3, end: 3 }, 'quote'))).toBe('said');
    expect(apply('## x', setLineStyle('## x', { start: 4, end: 4 }, 'body'))).toBe('x');
  });
  test('lineStyleAt tells which style the cursor’s line has', () => {
    const text = '# T\n- [ ] do\n2. two\nplain';
    expect(lineStyleAt(text, 1)).toBe('h1');
    expect(lineStyleAt(text, 6)).toBe('task');
    expect(lineStyleAt(text, 15)).toBe('number');
    expect(lineStyleAt(text, text.length)).toBe('body');
  });
});

test('clearFormat removes bold, italic, strikethrough, highlight and code marks from the selection', () => {
  expect(run('a **b** *c* ~~d~~ ==e== `f` g', 0, 29, clearFormat)).toBe('[a b c d e f g]');
});

describe('insertBlock', () => {
  test('a divider goes on a line of its own', () => {
    expect(apply('abc', insertBlock('abc', { start: 3, end: 3 }, 'divider'))).toBe('abc\n\n---\n');
    expect(apply('', insertBlock('', { start: 0, end: 0 }, 'divider'))).toBe('---\n');
  });
  test('a code block wraps the selected lines', () => {
    expect(apply('x = 1', insertBlock('x = 1', { start: 0, end: 5 }, 'code'))).toBe('```\nx = 1\n```');
  });
  test('a callout and a table', () => {
    expect(apply('', insertBlock('', { start: 0, end: 0 }, 'callout'))).toBe('> [!note]\n> ');
    expect(apply('', insertBlock('', { start: 0, end: 0 }, 'table'))).toBe('|  |  |\n| --- | --- |\n|  |  |\n');
  });
  test("today's date goes in at the cursor", () => {
    const e = insertBlock('On ', { start: 3, end: 3 }, 'date', new Date(2026, 11, 17));
    expect(apply('On ', e)).toBe('On 17 Dec 2026');
  });
});

test('webLink makes [text](https://) with the address selected to type over', () => {
  expect(run('see docs', 4, 8, webLink)).toBe('see [docs]([https://])');
  expect(run('', 0, 0, webLink)).toBe('[[link]](https://)');
});
