// ==text== (Markdown's highlight, as Obsidian writes it) and Kompas's colour tags
// (<span style="color:…">, <mark style="background:…">, src/notes/noteColors.ts) shown in Preview.
// Only these exact tags are read; any other HTML stays plain text.
import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import { Text } from 'react-native';
import { MarkdownIt } from 'react-native-markdown-display';
import { COLORS } from './noteColors';

type Token = { attrs: [string, string][] | null };
type InlineState = {
  pos: number;
  posMax: number;
  src: string;
  push: (type: string, tag: string, nesting: number) => Token;
  md: { inline: { tokenize: (s: InlineState) => void } };
  kompasOpen?: Record<string, number>;
};

const TAGS = [
  { type: 'kcolor', open: /^<span style="color:\s*(#[0-9a-fA-F]{6,8})">/, close: '</span>', attr: 'color' },
  { type: 'kmark', open: /^<mark style="background:\s*(#[0-9a-fA-F]{6,8})">/, close: '</mark>', attr: 'background' },
];

export function markdownWithHighlight() {
  const md = MarkdownIt({ typographer: true }); // react-native-markdown-display's own default
  md.inline.ruler.before('emphasis', 'mark', ((state: InlineState, silent: boolean) => {
    const { pos, src } = state;
    if (src.charCodeAt(pos) !== 0x3d || src.charCodeAt(pos + 1) !== 0x3d) return false;
    const end = src.indexOf('==', pos + 2);
    if (end < 0 || end === pos + 2 || end >= state.posMax) return false;
    if (!silent) {
      state.push('mark_open', 'mark', 1);
      const max = state.posMax;
      state.pos = pos + 2;
      state.posMax = end;
      state.md.inline.tokenize(state);
      state.posMax = max;
      state.push('mark_close', 'mark', -1);
    }
    state.pos = end + 2;
    return true;
  }) as never);
  // Colour tags: an opening tag counts only when its closing tag follows; a closing tag only when open.
  md.inline.ruler.before('emphasis', 'kompas_color', ((state: InlineState, silent: boolean) => {
    if (state.src.charCodeAt(state.pos) !== 0x3c) return false;
    const rest = state.src.slice(state.pos, state.posMax);
    const open = (state.kompasOpen ??= {});
    for (const tag of TAGS) {
      const m = rest.match(tag.open);
      if (m && rest.indexOf(tag.close, m[0].length) >= 0) {
        if (!silent) {
          state.push(`${tag.type}_open`, 'span', 1).attrs = [[tag.attr, m[1].toUpperCase()]];
          open[tag.type] = (open[tag.type] ?? 0) + 1;
        }
        state.pos += m[0].length;
        return true;
      }
      if (rest.startsWith(tag.close) && (open[tag.type] ?? 0) > 0) {
        if (!silent) {
          state.push(`${tag.type}_close`, 'span', -1);
          open[tag.type]--;
        }
        state.pos += tag.close.length;
        return true;
      }
    }
    return false;
  }) as never);
  return md;
}

type Node = { key: string; attributes?: Record<string, string> };

// The renderer gives every piece of text the note's own colour, which would win over a colour set on
// the wrapper: so the chosen colour goes onto each piece of text inside, bold and italic included.
function paint(children: ReactNode, color: string): ReactNode {
  return Children.map(children, (child) => {
    if (!isValidElement(child)) return child;
    const el = child as ReactElement<{ style?: unknown; children?: ReactNode }>;
    return cloneElement(el, { style: [el.props.style, { color }], children: paint(el.props.children, color) });
  });
}

/** `yellow`: the ==highlight== colour; `dark`: text colours use their light-mode shade when false. */
export const highlightRules = (yellow: string, dark = true) => ({
  mark: (node: Node, children: ReactNode) => (
    <Text key={node.key} style={{ backgroundColor: yellow, borderRadius: 3 }}>
      {children}
    </Text>
  ),
  kcolor: (node: Node, children: ReactNode) => {
    const hex = node.attributes?.color ?? '';
    const known = COLORS.find((c) => c.text === hex);
    return (
      <Text key={node.key} style={{ color: known && !dark ? known.textLight : hex }}>
        {paint(children, known && !dark ? known.textLight : hex)}
      </Text>
    );
  },
  kmark: (node: Node, children: ReactNode) => (
    <Text key={node.key} style={{ backgroundColor: node.attributes?.background, borderRadius: 3 }}>
      {children}
    </Text>
  ),
});
