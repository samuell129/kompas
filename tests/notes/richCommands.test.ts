// The right-click menu's commands in the rich editor: the same menu as in Markdown, acting on the rich
// document; the Markdown that comes out is what the Markdown editor's commands would write.
import { EditorState, TextSelection } from 'prosemirror-state';
import { addWebLink, colorsOfRich, lineStyleOfRich, runRich, webAddress } from '../../src/notes/rich/commands';
import { parseMarkdown, serializeDoc } from '../../src/notes/rich/markdownDoc';
import type { FormatCmd } from '../../src/notes/FormatMenu';

/** The note's Markdown after a command on the words `word` (or the cursor at its start when empty). */
function run(md: string, word: string, cmd: FormatCmd, cursorOnly = false) {
  const parsed = parseMarkdown(md);
  let state = EditorState.create({ doc: parsed.doc });
  let from = -1;
  state.doc.descendants((n, pos) => {
    if (from < 0 && n.isText && n.text!.includes(word)) from = pos + n.text!.indexOf(word);
    return from < 0;
  });
  state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, from, cursorOnly ? from : from + word.length)));
  const ok = runRich(cmd, state, (tr) => {
    state = state.apply(tr);
  });
  return { ok, md: serializeDoc(state.doc, parsed), state };
}

test('marks: bold, italic, strike, highlight and code, each toggled on the selected words', () => {
  expect(run('Book the train.\n', 'train', { wrap: '**' }).md).toBe('Book the **train**.\n');
  expect(run('Book the train.\n', 'train', { wrap: '*' }).md).toBe('Book the *train*.\n');
  expect(run('Book the train.\n', 'train', { wrap: '~~' }).md).toBe('Book the ~~train~~.\n');
  expect(run('Book the train.\n', 'train', { wrap: '==' }).md).toBe('Book the ==train==.\n');
  expect(run('Book the train.\n', 'train', { wrap: '`' }).md).toBe('Book the `train`.\n');
  expect(run('Book the **train**.\n', 'train', { wrap: '**' }).md).toBe('Book the train.\n');
});

test('colours: text colour and highlight colours as Kompas writes them; null takes them off', () => {
  expect(run('a red word\n', 'red', { kind: 'text', color: 'Red' }).md).toBe('a <span style="color:#FF6B6B">red</span> word\n');
  expect(run('a green word\n', 'green', { kind: 'highlight', color: 'Green' }).md).toBe(
    'a <mark style="background:#34C75959">green</mark> word\n',
  );
  expect(run('a yellow word\n', 'yellow', { kind: 'highlight', color: 'Yellow' }).md).toBe('a ==yellow== word\n');
  expect(run('a <span style="color:#FF6B6B">red</span> word\n', 'red', { kind: 'text', color: null }).md).toBe('a red word\n');
  const r = run('a <span style="color:#FF6B6B">==red==</span> word\n', 'red', 'clear');
  expect(r.md).toBe('a red word\n');
});

test('the menu ticks the colours and the line style under the cursor', () => {
  const { state } = run('# Head\n\na <span style="color:#FF6B6B">==red==</span> word\n', 'red', 'copy');
  expect(colorsOfRich(state)).toEqual({ text: 'Red', highlight: 'Yellow' });
  expect(lineStyleOfRich(run('# Head\n', 'Head', 'copy').state)).toBe('h1');
  expect(lineStyleOfRich(run('- [ ] a\n', 'a', 'copy').state)).toBe('task');
  expect(lineStyleOfRich(run('1. a\n', 'a', 'copy').state)).toBe('number');
  expect(lineStyleOfRich(run('> a\n', 'a', 'copy').state)).toBe('quote');
});

test('paragraph styles: headings, lists, tasks and quotes, and back to body text', () => {
  expect(run('Plan\n', 'Plan', { line: 'h2' }).md).toBe('## Plan\n');
  expect(run('## Plan\n', 'Plan', { line: 'body' }).md).toBe('Plan\n');
  expect(run('Milk\n', 'Milk', { line: 'bullet' }).md).toBe('- Milk\n');
  expect(run('Milk\n', 'Milk', { line: 'number' }).md).toBe('1. Milk\n');
  expect(run('Milk\n', 'Milk', { line: 'task' }).md).toBe('- [ ] Milk\n');
  expect(run('Milk\n', 'Milk', { line: 'quote' }).md).toBe('> Milk\n');
  expect(run('- Milk\n', 'Milk', { line: 'body' }).md).toBe('Milk\n');
  expect(run('- Milk\n', 'Milk', { line: 'task' }).md).toBe('- [ ] Milk\n');
  expect(run('> Milk\n', 'Milk', { line: 'h1' }).md).toBe('# Milk\n');
});

test('insert: divider, code block, callout and date', () => {
  expect(run('Above\n', 'Above', { block: 'divider' }, true).md).toMatch(/^Above\n\n---/);
  expect(run('let x\n', 'let x', { block: 'code' }).md).toBe('```\nlet x\n```\n');
  expect(run('Look\n', 'Look', { block: 'callout' }).md).toBe('> [!note]\n> Look\n');
  expect(run('Today \n', 'Today', { block: 'date' }, true).md).toMatch(/^\d{1,2} [A-Z][a-z]{2} \d{4}Today/);
});

test('commands the editor does itself (clipboard, links) are not handled here', () => {
  expect(run('a\n', 'a', 'copy').ok).toBe(false);
  expect(run('a\n', 'a', 'noteLink').ok).toBe(false);
});

describe('web link without prompt() (Phase 6 follow-up: prompt() does not exist in the PC app or the phone web view)', () => {
  /** The note's Markdown after adding `href` on `word` (or at the cursor before it when empty). */
  function link(md: string, word: string, href: string, cursorOnly = false) {
    const parsed = parseMarkdown(md);
    let state = EditorState.create({ doc: parsed.doc });
    let from = -1;
    state.doc.descendants((n, pos) => {
      if (from < 0 && n.isText && n.text!.includes(word)) from = pos + n.text!.indexOf(word);
      return from < 0;
    });
    state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, from, cursorOnly ? from : from + word.length)));
    const ok = addWebLink(state, (tr) => (state = state.apply(tr)), href);
    return { ok, md: serializeDoc(state.doc, parsed), state };
  }

  test('selected words become the link; the cursor lands after it', () => {
    const r = link('Book the train.\n', 'train', 'https://cd.cz');
    expect(r.md).toBe('Book the [train](https://cd.cz).\n');
    expect(r.state.selection.empty).toBe(true);
    expect(r.state.doc.textBetween(0, r.state.selection.from)).toBe('Book the train');
  });
  test('with nothing selected, the address goes in as its own link', () => {
    expect(link('Book the train.\n', 'train', 'https://cd.cz', true).md).toBe('Book the <https://cd.cz>train.\n');
  });
  test('webAddress: adds https:// when left out, trims, and refuses blank or spaced text', () => {
    expect(webAddress(' cd.cz ')).toBe('https://cd.cz');
    expect(webAddress('http://a.b/c')).toBe('http://a.b/c');
    expect(webAddress('mailto:x@y.cz')).toBe('mailto:x@y.cz');
    expect(webAddress('https://')).toBeNull();
    expect(webAddress('   ')).toBeNull();
    expect(webAddress('two words')).toBeNull();
  });
});
