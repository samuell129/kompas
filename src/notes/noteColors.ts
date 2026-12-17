// Text colour and highlight colours in notes (layout A, owner's pick 17 Dec, docs/mockups/note-colors.png).
// Markdown has no colours, so a coloured word is saved as a small HTML tag that Obsidian shows too:
// <span style="color:#FF6B6B">word</span> and <mark style="background:#FF525259">word</mark>.
// Yellow highlight stays Markdown's own ==word==.
import type { Edit, Sel } from './mdFormat';

export type ColorName = 'Gray' | 'Brown' | 'Red' | 'Orange' | 'Yellow' | 'Green' | 'Blue' | 'Purple' | 'Pink';
export type ColorKind = 'text' | 'highlight';

/** text: the saved shade (readable on dark); textLight: what Preview shows in light mode; highlight: see-through. */
export const COLORS: { name: ColorName; text: string; textLight: string; highlight: string }[] = [
  { name: 'Gray', text: '#8E8E93', textLight: '#636366', highlight: '#8E8E9359' },
  { name: 'Brown', text: '#B5835A', textLight: '#8A5A33', highlight: '#B5835A59' },
  { name: 'Red', text: '#FF6B6B', textLight: '#D1242F', highlight: '#FF525259' },
  { name: 'Orange', text: '#FF9F43', textLight: '#C2570C', highlight: '#FF9F4361' },
  { name: 'Yellow', text: '#F5C542', textLight: '#9A6B00', highlight: '#FFD60A66' },
  { name: 'Green', text: '#4CD07D', textLight: '#1F8A4C', highlight: '#34C75959' },
  { name: 'Blue', text: '#4DA3FF', textLight: '#0B63C9', highlight: '#0A84FF59' },
  { name: 'Purple', text: '#B48CFF', textLight: '#7A3FC9', highlight: '#AF52DE61' },
  { name: 'Pink', text: '#FF7EB6', textLight: '#C4246F', highlight: '#FF379159' },
];

const byHex = (kind: ColorKind, hex: string) =>
  COLORS.find((c) => (kind === 'text' ? c.text : c.highlight) === hex.toUpperCase())?.name ?? null;

const TAGS = {
  text: { open: /<span style="color:\s*(#[0-9a-fA-F]{6,8})">$/, start: /^<span style="color:\s*(#[0-9a-fA-F]{6,8})">/, close: '</span>' },
  highlight: {
    open: /<mark style="background:\s*(#[0-9a-fA-F]{6,8})">$/,
    start: /^<mark style="background:\s*(#[0-9a-fA-F]{6,8})">/,
    close: '</mark>',
  },
};
const openTag = (kind: ColorKind, c: (typeof COLORS)[number]) =>
  kind === 'text' ? `<span style="color:${c.text}">` : `<mark style="background:${c.highlight}">`;

/** The colour wrapper around the selection (outside it, or as its own first and last characters). */
function wrapperOf(text: string, sel: Sel, kind: ColorKind): { from: number; to: number; inner: Sel; color: ColorName | null } | null {
  const t = TAGS[kind];
  const before = text.slice(0, sel.start).match(t.open);
  if (before && text.startsWith(t.close, sel.end))
    return { from: sel.start - before[0].length, to: sel.end + t.close.length, inner: sel, color: byHex(kind, before[1]) };
  const part = text.slice(sel.start, sel.end);
  const head = part.match(t.start);
  if (head && part.endsWith(t.close) && part.length >= head[0].length + t.close.length)
    return {
      from: sel.start,
      to: sel.end,
      inner: { start: sel.start + head[0].length, end: sel.end - t.close.length },
      color: byHex(kind, head[1]),
    };
  if (kind === 'highlight') {
    if (text.slice(sel.start - 2, sel.start) === '==' && text.startsWith('==', sel.end))
      return { from: sel.start - 2, to: sel.end + 2, inner: sel, color: 'Yellow' };
    if (part.length >= 4 && part.startsWith('==') && part.endsWith('=='))
      return { from: sel.start, to: sel.end, inner: { start: sel.start + 2, end: sel.end - 2 }, color: 'Yellow' };
  }
  return null;
}

/** Gives the selected words a text colour or highlight; another colour replaces it, null takes it off. */
export function setColor(text: string, sel: Sel, kind: ColorKind, color: ColorName | null): Edit {
  const w = wrapperOf(text, sel, kind);
  const from = w ? w.from : sel.start;
  const to = w ? w.to : sel.end;
  const inner = w ? text.slice(w.inner.start, w.inner.end) : text.slice(sel.start, sel.end);
  const c = COLORS.find((x) => x.name === color);
  const open = !c ? '' : kind === 'highlight' && c.name === 'Yellow' ? '==' : openTag(kind, c);
  const close = !c ? '' : kind === 'highlight' && c.name === 'Yellow' ? '==' : TAGS[kind].close;
  return { from, to, insert: open + inner + close, sel: { start: from + open.length, end: from + open.length + inner.length } };
}

/** Which colours the selected words have (for the menu's ticks). */
export function colorsAt(text: string, sel: Sel): { text: ColorName | null; highlight: ColorName | null } {
  // Either may sit inside the other: look around the selection, then around the other's wrapper.
  const h0 = wrapperOf(text, sel, 'highlight');
  const t = wrapperOf(text, sel, 'text') ?? (h0 ? wrapperOf(text, { start: h0.from, end: h0.to }, 'text') : null);
  const h = h0 ?? (t ? (wrapperOf(text, t.inner, 'highlight') ?? wrapperOf(text, { start: t.from, end: t.to }, 'highlight')) : null);
  return { text: t?.color ?? null, highlight: h?.color ?? null };
}

/** Removes colour tags from a piece of text (Clear formatting). */
export const stripColorTags = (s: string) =>
  s.replace(/<span style="color:\s*#[0-9a-fA-F]{6,8}">|<\/span>|<mark style="background:\s*#[0-9a-fA-F]{6,8}">|<\/mark>/g, '');
