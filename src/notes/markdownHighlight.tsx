// ==text== (Markdown's highlight, as Obsidian writes it) shown highlighted in a note's Preview.
import type { ReactNode } from 'react';
import { Text } from 'react-native';
import { MarkdownIt } from 'react-native-markdown-display';

type InlineState = {
  pos: number;
  posMax: number;
  src: string;
  push: (type: string, tag: string, nesting: number) => unknown;
  md: { inline: { tokenize: (s: InlineState) => void } };
};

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
  return md;
}

export const highlightRules = (color: string) => ({
  mark: (node: { key: string }, children: ReactNode) => (
    <Text key={node.key} style={{ backgroundColor: color, borderRadius: 3 }}>
      {children}
    </Text>
  ),
});
