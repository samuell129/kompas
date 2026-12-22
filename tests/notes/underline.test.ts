// Underline (owner's pick A, 22 Dec): Markdown has none, so it is saved as <u>word</u>, which Obsidian shows too.
// Before this, the underline from the iPhone's own text menu was lost.
import { extractTitle } from '../../src/model/note';
import { formatKey } from '../../src/notes/formatField';
import { apply, clearFormat, indentLines, lineStyleAt, marksOn, setLineStyle, toggleWrap } from '../../src/notes/mdFormat';
import { EditorState, TextSelection } from 'prosemirror-state';
import { marksOfRich, runRich } from '../../src/notes/rich/commands';
import { parseMarkdown, serializeDoc } from '../../src/notes/rich/markdownDoc';
import type { FormatCmd } from '../../src/notes/FormatMenu';

function rich(md: string, word: string, cmd?: FormatCmd) {
  const parsed = parseMarkdown(md);
  let state = EditorState.create({ doc: parsed.doc });
  let from = -1;
  state.doc.descendants((n, pos) => {
    if (from < 0 && n.isText && n.text!.includes(word)) from = pos + n.text!.indexOf(word);
  });
  state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, from, from + word.length)));
  if (cmd) runRich(cmd, state, (tr) => (state = state.apply(tr)));
  return { md: serializeDoc(state.doc, parsed), marks: marksOfRich(state) };
}

test('rich text: underline is written as <u>, read back, and taken off again', () => {
  expect(rich('Book the train.\n', 'train', { wrap: '<u>' }).md).toBe('Book the <u>train</u>.\n');
  expect(rich('Book the <u>train</u>.\n', 'train').marks).toEqual(['<u>']);
  expect(rich('Book the <u>train</u>.\n', 'train', { wrap: '<u>' }).md).toBe('Book the train.\n');
  expect(rich('Book the <u>train</u>.\n', 'train', 'clear').md).toBe('Book the train.\n');
});

test('rich text: underline together with bold and a colour survives a change', () => {
  const src = 'a <span style="color:#FF6B6B"><u>**red**</u></span> word\n';
  expect(rich(src, 'red').marks.sort()).toEqual(['**', '<u>']);
  const out = rich(src, 'word', { wrap: '*' }).md;
  expect(rich(out, 'red').marks.sort()).toEqual(['**', '<u>']);
  expect(out).toContain('*word*');
});

test('a lone <u> without its end stays as it was typed', () => {
  expect(rich('a <u> b\n\nend\n', 'end', { wrap: '**' }).md).toBe('a <u> b\n\n**end**\n');
});

test('Markdown: underline wraps, comes off, and Clear formatting removes it', () => {
  const on = toggleWrap('one two', { start: 4, end: 7 }, '<u>');
  expect(apply('one two', on)).toBe('one <u>two</u>');
  expect(on.sel).toEqual({ start: 7, end: 10 });
  expect(apply('one <u>two</u>', toggleWrap('one <u>two</u>', { start: 7, end: 10 }, '<u>'))).toBe('one two');
  expect(apply('one <u>two</u>', toggleWrap('one <u>two</u>', { start: 4, end: 14 }, '<u>'))).toBe('one two');
  expect(apply('<u>two</u>', clearFormat('<u>two</u>', { start: 0, end: 10 }))).toBe('two');
  expect(marksOn('one <u>two</u> **x**', { start: 7, end: 10 })).toEqual(['<u>']);
  expect(marksOn('***x***', { start: 3, end: 4 }).sort()).toEqual(['*', '**']);
});

test('Ctrl+U underlines; a title is shown without the marks', () => {
  expect(formatKey({ key: 'u', ctrlKey: true, metaKey: false, shiftKey: false, altKey: false })).toEqual({ wrap: '<u>' });
  expect(extractTitle('# My <u>trip</u>\ntext')).toBe('My trip');
});

test('indent and outdent move a list item one step, in rich text and Markdown', () => {
  expect(rich('- a\n- b\n', 'b', 'indent').md).toBe('- a\n  - b\n');
  expect(rich('- a\n  - b\n', 'b', 'outdent').md).toBe('- a\n- b\n');
  const text = '- a\n- b';
  expect(apply(text, indentLines(text, { start: 6, end: 6 }, 1))).toBe('- a\n  - b');
  expect(apply('- a\n  - b', indentLines('- a\n  - b', { start: 9, end: 9 }, -1))).toBe('- a\n- b');
  expect(apply('1. a\n2. b', indentLines('1. a\n2. b', { start: 8, end: 8 }, 1))).toBe('1. a\n   2. b');
  expect(apply('plain', indentLines('plain', { start: 2, end: 2 }, 1))).toBe('plain');
  // An indented item is still a list item, and changing its kind keeps its place.
  expect(lineStyleAt('- a\n  - b', 9)).toBe('bullet');
  expect(apply('- a\n  - b', setLineStyle('- a\n  - b', { start: 9, end: 9 }, 'task'))).toBe('- a\n  - [ ] b');
});
