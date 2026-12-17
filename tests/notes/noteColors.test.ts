import { colorsAt, COLORS, setColor } from '../../src/notes/noteColors';
import { apply, clearFormat } from '../../src/notes/mdFormat';

const run = (text: string, start: number, end: number, kind: 'text' | 'highlight', color: string | null) => {
  const e = setColor(text, { start, end }, kind, color as never);
  const out = apply(text, e);
  return out.slice(0, e.sel.start) + '[' + out.slice(e.sel.start, e.sel.end) + ']' + out.slice(e.sel.end);
};

test('nine colours, each with a text shade for dark and light mode and a see-through highlight', () => {
  expect(COLORS.map((c) => c.name)).toEqual(['Gray', 'Brown', 'Red', 'Orange', 'Yellow', 'Green', 'Blue', 'Purple', 'Pink']);
  for (const c of COLORS) expect([c.text, c.textLight, c.highlight].every((h) => /^#[0-9A-F]{6}([0-9A-F]{2})?$/.test(h))).toBe(true);
});

test('text colour wraps the words in a span and keeps them selected', () => {
  expect(run('a big b', 2, 5, 'text', 'Red')).toBe('a <span style="color:#FF6B6B">[big]</span> b');
});

test('another colour replaces the old one; Default takes it off', () => {
  const red = 'a <span style="color:#FF6B6B">big</span> b';
  expect(run(red, 30, 33, 'text', 'Blue')).toBe('a <span style="color:#4DA3FF">[big]</span> b');
  expect(run(red, 30, 33, 'text', null)).toBe('a [big] b');
  expect(run(red, 2, 40, 'text', null)).toBe('a [big] b'); // the tags selected too
});

test('highlight: yellow stays ==text==, other colours use <mark>, and they replace each other', () => {
  expect(run('a big b', 2, 5, 'highlight', 'Yellow')).toBe('a ==[big]== b');
  expect(run('a ==big== b', 4, 7, 'highlight', 'Red')).toBe('a <mark style="background:#FF525259">[big]</mark> b');
  const red = 'a <mark style="background:#FF525259">big</mark> b';
  expect(run(red, 37, 40, 'highlight', 'Yellow')).toBe('a ==[big]== b');
  expect(run(red, 37, 40, 'highlight', null)).toBe('a [big] b');
});

test('text colour and highlight go on the same words', () => {
  const t = 'a <span style="color:#FF6B6B">big</span> b';
  expect(run(t, 30, 33, 'highlight', 'Yellow')).toBe('a <span style="color:#FF6B6B">==[big]==</span> b');
});

test('colorsAt tells which colours the selected words have', () => {
  const t = 'a <span style="color:#4DA3FF">==big==</span> b';
  expect(colorsAt(t, { start: 32, end: 35 })).toEqual({ text: 'Blue', highlight: 'Yellow' });
  expect(colorsAt('plain', { start: 0, end: 5 })).toEqual({ text: null, highlight: null });
});

test('Clear formatting removes colour tags too', () => {
  const t = '<span style="color:#FF6B6B">x</span> <mark style="background:#FF525259">y</mark>';
  expect(apply(t, clearFormat(t, { start: 0, end: t.length }))).toBe('x y');
});
