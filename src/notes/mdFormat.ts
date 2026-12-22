// Formatting commands for a note's Markdown text (the right-click menu, layout A, 17 Dec, and the
// phone's format row). Each command returns one replacement - `from`..`to` becomes `insert` - and
// the selection after it, so the web editor can apply it as typing (Ctrl+Z still undoes it).
import { stripColorTags } from './noteColors';

export type Sel = { start: number; end: number };
export type Edit = { from: number; to: number; insert: string; sel: Sel };
export type Mark = '**' | '*' | '~~' | '==' | '`' | '<u>';
export type LineStyle = 'body' | 'h1' | 'h2' | 'h3' | 'bullet' | 'number' | 'task' | 'quote';
export type Block = 'table' | 'callout' | 'divider' | 'code' | 'date';

export const apply = (text: string, e: Edit) => text.slice(0, e.from) + e.insert + text.slice(e.to);

/** Underline is the one mark that closes differently: Markdown has none, so it is <u>…</u> (Obsidian shows it too). */
const closeOf = (mark: Mark) => (mark === '<u>' ? '</u>' : mark);

/** How many marks of `mark` touch position `at` from the left (`dir` -1) or right (1): stars count one by one. */
function marksAt(text: string, at: number, mark: Mark, dir: -1 | 1): boolean {
  const want = dir < 0 ? mark : closeOf(mark);
  const s = dir < 0 ? text.slice(Math.max(0, at - want.length), at) : text.slice(at, at + want.length);
  if (s !== want) return false;
  if (mark !== '*') return true;
  // A single star next to "**" is italic only when there are three (bold + italic).
  let n = 0;
  for (let i = dir < 0 ? at - 1 : at; i >= 0 && i < text.length && text[i] === '*'; i += dir) n++;
  return n % 2 === 1;
}

/** Where the selection already has `mark`: right around it, or as its own first and last characters. */
function markedAt(text: string, { start, end }: Sel, mark: Mark): 'around' | 'inside' | null {
  const m = mark.length;
  const c = closeOf(mark).length;
  const inner = text.slice(start, end);
  if (marksAt(text, start, mark, -1) && marksAt(text, end, mark, 1)) return 'around';
  if (inner.length >= m + c && marksAt(inner, m, mark, -1) && marksAt(inner, inner.length - c, mark, 1)) return 'inside';
  return null;
}

/** Puts `mark` around the selection, or takes it off when it is already there. */
export function toggleWrap(text: string, sel: Sel, mark: Mark): Edit {
  const { start, end } = sel;
  const m = mark.length;
  const close = closeOf(mark);
  const inner = text.slice(start, end);
  const at = markedAt(text, sel, mark);
  if (at === 'around') return { from: start - m, to: end + close.length, insert: inner, sel: { start: start - m, end: end - m } };
  if (at === 'inside') return { from: start, to: end, insert: inner.slice(m, -close.length), sel: { start, end: end - m - close.length } };
  return { from: start, to: end, insert: mark + inner + close, sel: { start: start + m, end: end + m } };
}

const MARKS: Mark[] = ['**', '*', '<u>', '~~', '==', '`'];
/** The marks the selected words have (the phone's format bar lights their buttons). */
export function marksOn(text: string, sel: Sel): Mark[] {
  // One mark may sit around another (<u>**word**</u>): step outwards through them.
  const found: Mark[] = [];
  let s = sel;
  for (let i = 0; i < MARKS.length; i++) {
    const m = MARKS.find((x) => !found.includes(x) && markedAt(text, s, x));
    if (!m) break;
    found.push(m);
    if (markedAt(text, s, m) === 'around') s = { start: s.start - m.length, end: s.end + closeOf(m).length };
  }
  return found;
}

const PREFIX = /^(#{1,6} |\s*[-*+] \[[ xX]\] |\s*[-*+] |\s*\d+\. |> )/;
const STYLE_OF: [RegExp, LineStyle][] = [
  [/^# /, 'h1'],
  [/^## /, 'h2'],
  [/^### /, 'h3'],
  [/^\s*[-*+] \[[ xX]\] /, 'task'],
  [/^\s*[-*+] /, 'bullet'],
  [/^\s*\d+\. /, 'number'],
  [/^> /, 'quote'],
];
const styleOf = (line: string): LineStyle => STYLE_OF.find(([re]) => re.test(line))?.[1] ?? 'body';
const prefixFor = (style: LineStyle, n: number) =>
  ({ body: '', h1: '# ', h2: '## ', h3: '### ', bullet: '- ', number: `${n}. `, task: '- [ ] ', quote: '> ' })[style];

/** The selected lines: where they start and end in the text. */
function linesOf(text: string, sel: Sel) {
  const from = text.lastIndexOf('\n', sel.start - 1) + 1;
  const endAt = sel.end > sel.start && text[sel.end - 1] === '\n' ? sel.end - 1 : sel.end;
  const nl = text.indexOf('\n', endAt);
  const to = nl < 0 ? text.length : nl;
  return { from, to, lines: text.slice(from, to).split('\n') };
}

export const lineStyleAt = (text: string, at: number) => styleOf(linesOf(text, { start: at, end: at }).lines[0]);

/** Gives every selected line a heading, list or quote style; the style they all have already turns back to body. */
export function setLineStyle(text: string, sel: Sel, style: LineStyle): Edit {
  const { from, to, lines } = linesOf(text, sel);
  const target = style !== 'body' && lines.every((l) => styleOf(l) === style) ? 'body' : style;
  const isList = (st: LineStyle) => st === 'bullet' || st === 'number' || st === 'task';
  // An indented list item that becomes another kind of list item keeps its place.
  const indent = (l: string) => (isList(target) && isList(styleOf(l)) ? l.match(/^\s*/)![0] : '');
  const next = lines.map((l, i) => indent(l) + prefixFor(target, i + 1) + l.replace(PREFIX, ''));
  // Map the selection through the first and last line's change.
  const firstOld = (lines[0].match(PREFIX)?.[0] ?? '').length;
  const firstNew = next[0].length - (lines[0].length - firstOld);
  const map = (pos: number) => {
    if (lines.length === 1 || pos <= from + lines[0].length) return Math.max(from + firstNew, pos - firstOld + firstNew);
    return pos + next.join('\n').length - lines.join('\n').length;
  };
  return { from, to, insert: next.join('\n'), sel: { start: map(sel.start), end: map(sel.end) } };
}

/** Moves the selected list items one step in (1) or out (-1); other lines stay. */
export function indentLines(text: string, sel: Sel, dir: 1 | -1): Edit {
  const { from, to, lines } = linesOf(text, sel);
  const next = lines.map((l) => {
    const kind = styleOf(l);
    if (kind !== 'bullet' && kind !== 'number' && kind !== 'task') return l;
    const step = kind === 'number' ? 3 : 2; // under the text of the item above
    return dir > 0 ? ' '.repeat(step) + l : l.replace(new RegExp(`^( {1,${step}}|\\t)`), '');
  });
  const first = next[0].length - lines[0].length;
  const all = next.join('\n').length - lines.join('\n').length;
  const end = Math.max(from, sel.end + all);
  return { from, to, insert: next.join('\n'), sel: { start: Math.min(end, Math.max(from, sel.start + first)), end } };
}

/** Takes bold, italic, strikethrough, highlight and code marks out of the selection. */
export function clearFormat(text: string, sel: Sel): Edit {
  const plain = stripColorTags(text.slice(sel.start, sel.end))
    .replace(/<\/?u>/g, '')
    .replace(/(\*\*|__|~~|==|`)(.+?)\1/g, '$2')
    .replace(/(\*|_)(\S(?:.*?\S)?)\1/g, '$2');
  return { from: sel.start, to: sel.end, insert: plain, sel: { start: sel.start, end: sel.start + plain.length } };
}

export const dateLabel = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

/** Inserts a block at the cursor on lines of its own (a date goes in at the cursor). */
export function insertBlock(text: string, sel: Sel, kind: Block, now = new Date()): Edit {
  const inner = text.slice(sel.start, sel.end);
  if (kind === 'date') {
    const d = dateLabel(now);
    return { from: sel.start, to: sel.end, insert: d, sel: { start: sel.start + d.length, end: sel.start + d.length } };
  }
  const atLineStart = sel.start === 0 || text[sel.start - 1] === '\n';
  const before = atLineStart
    ? sel.start > 0 && kind === 'divider' && text[sel.start - 2] !== '\n'
      ? '\n'
      : ''
    : kind === 'divider'
      ? '\n\n'
      : '\n';
  let body: string;
  let caret: number; // within body
  if (kind === 'code') {
    body = '```\n' + inner + '\n```';
    caret = 4 + inner.length;
  } else if (kind === 'callout') {
    body = '> [!note]\n> ' + inner.split('\n').join('\n> ');
    caret = body.length;
  } else if (kind === 'table') {
    body = '|  |  |\n| --- | --- |\n|  |  |\n';
    caret = 2;
  } else {
    body = '---\n';
    caret = body.length;
  }
  const at = sel.start + before.length + caret;
  return { from: sel.start, to: sel.end, insert: before + body, sel: { start: at, end: at } };
}

/** [text](https://) with the address selected, to type over. */
export function webLink(text: string, sel: Sel): Edit {
  const label = text.slice(sel.start, sel.end) || 'link';
  const insert = `[${label}](https://)`;
  if (sel.start === sel.end)
    return { from: sel.start, to: sel.end, insert, sel: { start: sel.start + 1, end: sel.start + 1 + label.length } };
  const a = sel.start + label.length + 3;
  return { from: sel.start, to: sel.end, insert, sel: { start: a, end: a + 8 } };
}
