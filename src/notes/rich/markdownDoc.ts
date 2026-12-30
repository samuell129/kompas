// A note's Markdown <-> the rich editor's document (option C, owner 18 Dec).
//
// The file stays the truth. A note is cut into its top-level blocks; each becomes one rich node and the
// block's exact source is remembered for that node. ProseMirror never changes a node nobody edited (it
// reuses the same object), so writing back gives every untouched block its original text, spacing and
// spelling; only edited blocks are written in the editor's spelling. What the editor doesn't model
// (tables, HTML, link definitions, anything the parser rejects) becomes a raw block holding its text.
import { MarkdownParser, MarkdownSerializer, MarkdownSerializerState, defaultMarkdownSerializer } from 'prosemirror-markdown';
import type { Mark, Node as PMNode } from 'prosemirror-model';
import { richSchema } from './schema';

// markdown-it ships no types here; the parser only needs `parse`.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const MarkdownIt = require('markdown-it') as (preset: string, opts: object) => MdIt;

type Token = {
  type: string;
  tag: string;
  markup: string;
  info: string;
  content: string;
  level: number;
  nesting: number;
  hidden: boolean;
  map: [number, number] | null;
  children: Token[] | null;
  attrs: [string, string][] | null;
  attrGet: (n: string) => string | null;
  attrSet: (n: string, v: string) => void;
};
type InlineState = {
  pos: number;
  posMax: number;
  src: string;
  push: (type: string, tag: string, nesting: number) => Token;
  md: { inline: { tokenize: (s: InlineState) => void } };
  kompasOpen?: Record<string, number>;
};
type MdIt = {
  parse: (src: string, env: object) => Token[];
  inline: { ruler: { before: (a: string, n: string, f: (s: InlineState, silent: boolean) => boolean) => void } };
  core: { ruler: { after: (a: string, n: string, f: (s: { tokens: Token[] }) => void) => void } };
  linkify: {
    set: (o: object) => void;
    add: (schema: string, rule: object) => void;
    match: (text: string) => { index: number; lastIndex: number; url: string }[] | null;
  };
  normalizeLink: (url: string) => string;
  validateLink: (url: string) => boolean;
};

const COLOR_TAGS = [
  { type: 'kcolor', open: /^<span style="color:\s*(#[0-9a-fA-F]{6,8})">/, close: '</span>', attr: 'color' },
  { type: 'kmark', open: /^<mark style="background:\s*(#[0-9a-fA-F]{6,8})">/, close: '</mark>', attr: 'background' },
  // Underline: Markdown has none, so it is the plain HTML tag (Obsidian shows it too).
  { type: 'kunder', open: /^<u>/, close: '</u>', attr: null },
];

function tokenizer(): MdIt {
  // html: raw HTML blocks become html_block (kept raw); typographer off so quotes never change.
  // linkify: a bare https:// address is a link you can tap (owner, 20 Dec); so is www.example.com (owner, 30 Dec);
  // other names (example.com, notes.md) stay text.
  const md = MarkdownIt('default', { html: true, linkify: true, typographer: false });
  md.linkify.set({ fuzzyLink: false, fuzzyEmail: false, fuzzyIP: false });
  md.linkify.add('www.', {
    // The same rules as for https://www.…, and a dot must follow (www.a is no address; me@www.a.cz is an e-mail).
    validate(text: string, pos: number, self: { testSchemaAt: (text: string, schema: string, pos: number) => number }) {
      if (text[pos - 5] === '@' || !/^[^\s.@/]+\.[^\s.@/]/.test(text.slice(pos))) return 0;
      const front = '//www.';
      return Math.max(0, self.testSchemaAt(`https:${front}${text.slice(pos)}`, 'https:', 6) - front.length);
    },
    normalize: (m: { url: string }) => void (m.url = `https://${m.url}`),
  });
  // ==highlight== (as Obsidian writes it)
  md.inline.ruler.before('emphasis', 'kmark_hl', (state, silent) => {
    const { pos, src } = state;
    if (src.charCodeAt(pos) !== 0x3d || src.charCodeAt(pos + 1) !== 0x3d) return false;
    const end = src.indexOf('==', pos + 2);
    if (end < 0 || end === pos + 2 || end >= state.posMax) return false;
    if (!silent) {
      state.push('hl_open', 'mark', 1);
      const max = state.posMax;
      state.pos = pos + 2;
      state.posMax = end;
      state.md.inline.tokenize(state);
      state.posMax = max;
      state.push('hl_close', 'mark', -1);
    }
    state.pos = end + 2;
    return true;
  });
  // Kompas's colour tags (src/notes/noteColors.ts); an opening tag counts only when its closing tag follows.
  md.inline.ruler.before('emphasis', 'kcolors', (state, silent) => {
    if (state.src.charCodeAt(state.pos) !== 0x3c) return false;
    const rest = state.src.slice(state.pos, state.posMax);
    const open = (state.kompasOpen ??= {});
    for (const tag of COLOR_TAGS) {
      const m = rest.match(tag.open);
      if (m && rest.indexOf(tag.close, m[0].length) >= 0) {
        if (!silent) {
          const tok = state.push(`${tag.type}_open`, 'span', 1);
          if (tag.attr) tok.attrSet(tag.attr, m[1].toUpperCase());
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
  });
  // Task items: "- [ ] " / "- [x] " at the start of a list item's first paragraph.
  md.core.ruler.after('inline', 'ktasks', (state) => {
    const t = state.tokens;
    for (let i = 0; i < t.length; i++) {
      if (t[i].type !== 'list_item_open') continue;
      const inline = t[i + 2];
      if (t[i + 1]?.type !== 'paragraph_open' || inline?.type !== 'inline') continue;
      const m = inline.content.match(/^\[( |x|X)\](?: |$)/);
      const first = inline.children?.[0];
      if (!m || first?.type !== 'text' || !first.content.startsWith(m[0])) continue;
      t[i].attrSet('data-checked', m[1] === ' ' ? 'false' : 'true');
      inline.content = inline.content.slice(m[0].length);
      first.content = first.content.slice(m[0].length);
    }
  });
  // A line break inside a paragraph stays a line break (the parser would make it a space).
  md.core.ruler.after('ktasks', 'ksoftbreak', (state) => {
    for (const t of state.tokens)
      for (const c of t.children ?? [])
        if (c.type === 'softbreak') {
          c.type = 'text';
          c.content = '\n';
        }
  });
  return md;
}

const listIsTight = (tokens: Token[], i: number) => {
  while (++i < tokens.length) if (tokens[i].type !== 'list_item_open') return tokens[i].hidden;
  return false;
};

const md = tokenizer();

/** The bare web addresses in a text, by the rules the note is read with. */
export function webAddressesIn(text: string): { from: number; to: number; href: string }[] {
  if (!/:|\/\/|www\./i.test(text)) return [];
  return (md.linkify.match(text) ?? [])
    .map((m) => ({ from: m.index, to: m.lastIndex, href: md.normalizeLink(m.url) }))
    .filter((a) => md.validateLink(a.href));
}

const parser = new MarkdownParser(richSchema, md as never, {
  blockquote: { block: 'blockquote' },
  paragraph: { block: 'paragraph' },
  list_item: {
    block: 'list_item',
    getAttrs: (tok) => {
      const c = (tok as unknown as Token).attrGet('data-checked');
      return { checked: c === null ? null : c === 'true' };
    },
  },
  bullet_list: {
    block: 'bullet_list',
    getAttrs: (tok, tokens, i) => ({ tight: listIsTight(tokens as never, i), bullet: tok.markup || '-' }),
  },
  ordered_list: {
    block: 'ordered_list',
    getAttrs: (tok, tokens, i) => ({
      order: +((tok as unknown as Token).attrGet('start') ?? 1) || 1,
      tight: listIsTight(tokens as never, i),
      delim: tok.markup || '.',
    }),
  },
  heading: { block: 'heading', getAttrs: (tok) => ({ level: +tok.tag.slice(1) }) },
  code_block: { block: 'code_block', noCloseToken: true },
  fence: { block: 'code_block', getAttrs: (tok) => ({ params: tok.info || '' }), noCloseToken: true },
  hr: { node: 'horizontal_rule' },
  image: {
    node: 'image',
    getAttrs: (tok) => ({
      src: (tok as unknown as Token).attrGet('src'),
      title: (tok as unknown as Token).attrGet('title') || null,
      alt: (tok as unknown as Token).children?.[0]?.content || null,
    }),
  },
  hardbreak: { node: 'hard_break' },
  em: { mark: 'em' },
  strong: { mark: 'strong' },
  s: { mark: 'strike' },
  hl: { mark: 'highlight' },
  kcolor: { mark: 'text_color', getAttrs: (tok) => ({ color: (tok as unknown as Token).attrGet('color') }) },
  kmark: { mark: 'mark_color', getAttrs: (tok) => ({ background: (tok as unknown as Token).attrGet('background') }) },
  kunder: { mark: 'underline' },
  link: {
    mark: 'link',
    getAttrs: (tok) => ({
      href: (tok as unknown as Token).attrGet('href'),
      title: (tok as unknown as Token).attrGet('title') || null,
      // A bare address typed in the text: written back bare, not as <…> or [..](..).
      bare: (tok as unknown as Token).markup === 'linkify',
    }),
  },
  code_inline: { mark: 'code', noCloseToken: true },
});

// --- Writing back --------------------------------------------------------------------------------

/** Escapes only what would turn typed text into formatting (plain brackets such as [!note] stay). */
function kEsc(str: string, startOfLine: boolean): string {
  let s = str
    .replace(/[`*\\_~]/g, (m, i: number) =>
      m === '_' && i > 0 && i + 1 < str.length && /\w/.test(str[i - 1]) && /\w/.test(str[i + 1]) ? m : '\\' + m,
    )
    .replace(/==/g, '\\==')
    .replace(/<(?=[A-Za-z/!])/g, '\\<')
    .replace(/\[(?=[^\]\n]*\]\()/g, '\\[')
    .replace(/\[\[/g, '\\[[');
  if (startOfLine)
    s = s
      .replace(/^(\+[ ]|[-*>])/, '\\$&')
      .replace(/^(\s*)(#{1,6})(\s|$)/, '$1\\$2$3')
      .replace(/^(\s*\d+)([.)])\s/, '$1\\$2 ');
  return s;
}

// The library's state class has an internal constructor; only its escaping changes here.
type StateCtor = new (nodes: unknown, marks: unknown, options: unknown) => { renderContent: (n: PMNode) => void; out: string };
const KompasState = class extends (MarkdownSerializerState as unknown as StateCtor) {
  esc(str: string, startOfLine = false) {
    return kEsc(str, startOfLine);
  }
};

const colorMark = (open: (m: Mark) => string, close: string) => ({
  open: (_s: unknown, m: Mark) => open(m),
  close,
  mixable: true,
  expelEnclosingWhitespace: true,
});

class KompasSerializer extends MarkdownSerializer {
  serialize(content: PMNode, options: object = {}) {
    const state = new KompasState(this.nodes, this.marks, { ...this.options, ...options });
    state.renderContent(content);
    return state.out;
  }
}

const base = defaultMarkdownSerializer;
const serializer = new KompasSerializer(
  {
    ...base.nodes,
    text(state, node) {
      // A bare address is written as typed: escaping its * or _ would break the address.
      const bare = node.marks.some((m) => m.type.name === 'link' && m.attrs.bare);
      state.text(node.text ?? '', !bare && !(state as unknown as { inAutolink?: boolean }).inAutolink);
    },
    bullet_list(state, node) {
      state.renderList(node, '  ', () => (node.attrs.bullet || '-') + ' ');
    },
    ordered_list(state, node) {
      const start = node.attrs.order ?? 1;
      const delim = node.attrs.delim || '.';
      const maxW = String(start + node.childCount - 1).length;
      state.renderList(node, state.repeat(' ', maxW + 2), (i) => {
        const n = String(start + i);
        return state.repeat(' ', maxW - n.length) + n + delim + ' ';
      });
    },
    list_item(state, node) {
      if (node.attrs.checked !== null) state.write(node.attrs.checked ? '[x] ' : '[ ] ');
      state.renderContent(node);
    },
    raw_block(state, node) {
      state.text(node.attrs.text, false);
      state.closeBlock(node);
    },
  },
  {
    ...base.marks,
    link: {
      open: (state, mark, parent, index) => (mark.attrs.bare ? '' : (base.marks.link.open as Function)(state, mark, parent, index)),
      close: (state, mark, parent, index) => (mark.attrs.bare ? '' : (base.marks.link.close as Function)(state, mark, parent, index)),
      mixable: false,
    },
    underline: { open: '<u>', close: '</u>', mixable: true, expelEnclosingWhitespace: true },
    strike: { open: '~~', close: '~~', mixable: true, expelEnclosingWhitespace: true },
    highlight: { open: '==', close: '==', mixable: true, expelEnclosingWhitespace: true },
    text_color: colorMark((m) => `<span style="color:${m.attrs.color}">`, '</span>'),
    mark_color: colorMark((m) => `<mark style="background:${m.attrs.background}">`, '</mark>'),
  },
  { strict: false },
);

// --- Cutting a note into blocks ----------------------------------------------------------------

type Piece = { src: string; gap: string; prev: PMNode | null };

export type ParsedNote = {
  doc: PMNode;
  /** Each untouched node's own source and the text that stood between it and the node before it. */
  pieces: Map<PMNode, Piece>;
  lead: string;
  first: PMNode | null;
  tail: string;
  last: PMNode | null;
  /** The original top-level nodes in order (an edited node takes the spacing of the one it replaced). */
  order: PMNode[];
};

const blank = (l: string) => l.trim() === '';
const raw = (text: string) => richSchema.node('raw_block', { text });

/** The one node a block of Markdown becomes; a raw block when the editor can't hold it faithfully. */
function nodeFor(src: string): PMNode {
  const tokens = md.parse(src, {});
  // No tokens: a link definition or similar that only feeds other blocks; keep it as written.
  if (!tokens.length || tokens.some((t) => t.type === 'html_block' || t.type.startsWith('table'))) return raw(src);
  try {
    const doc = parser.parse(src);
    if (doc.childCount !== 1) return raw(src);
    return doc.child(0);
  } catch {
    return raw(src); // a token the editor has no node for (inline HTML…)
  }
}

export function parseMarkdown(src: string): ParsedNote {
  const lines = src.split('\n');
  // Top-level blocks by their lines; lines no block covers but that aren't blank (link definitions…)
  // become raw blocks of their own, so nothing is lost.
  const ranges: [number, number][] = [];
  for (const t of md.parse(src, {})) if (t.level === 0 && t.nesting >= 0 && t.map) ranges.push([t.map[0], t.map[1]]);
  const all: [number, number][] = [];
  let at = 0;
  const gapRaw = (from: number, to: number) => {
    let a = from;
    let b = to;
    while (a < b && blank(lines[a])) a++;
    while (b > a && blank(lines[b - 1])) b--;
    if (a < b) all.push([a, b]);
  };
  for (const [s, e] of ranges) {
    if (s < at) continue;
    gapRaw(at, s);
    all.push([s, e]);
    at = e;
  }
  gapRaw(at, lines.length);
  all.sort((x, y) => x[0] - y[0]);

  const pieces = new Map<PMNode, Piece>();
  const nodes: PMNode[] = [];
  let prevEnd = 0;
  let prev: PMNode | null = null;
  for (const [s, e] of all) {
    // A block's map can end on a blank line it swallowed (loose lists); keep that line in the gap.
    let end = e;
    while (end > s + 1 && blank(lines[end - 1])) end--;
    const text = lines.slice(s, end).join('\n');
    const node = nodeFor(text);
    const gap = prev
      ? '\n' +
        lines
          .slice(prevEnd, s)
          .map((l) => l + '\n')
          .join('')
      : '';
    pieces.set(node, { src: text, gap, prev });
    nodes.push(node);
    prev = node;
    prevEnd = end;
  }
  const lead = all.length
    ? lines
        .slice(0, all[0][0])
        .map((l) => l + '\n')
        .join('')
    : '';
  const tail = all.length ? (prevEnd < lines.length ? '\n' + lines.slice(prevEnd).join('\n') : '') : src;
  const doc = richSchema.node('doc', null, nodes.length ? nodes : [richSchema.node('paragraph')]);
  return { doc, pieces, lead, first: nodes[0] ?? null, tail, last: prev, order: nodes };
}

/** The note's Markdown for a document: untouched blocks exactly as they were, edited ones re-written. */
export function serializeDoc(doc: PMNode, from: ParsedNote): string {
  const empty = doc.childCount === 1 && doc.child(0).type.name === 'paragraph' && doc.child(0).content.size === 0;
  if (empty) return from.first ? '' : from.tail; // an empty note stays as it was (blank lines and all)
  const present = new Set<PMNode>();
  doc.forEach((n) => present.add(n));
  const gone = (n: PMNode | null | undefined) => !!n && !present.has(n);
  // The original node an edited node most likely replaced: the one that came right after `before`.
  const replaced = (before: PMNode | null): PMNode | undefined => {
    if (before === null) return gone(from.order[0]) ? from.order[0] : undefined;
    const k = from.order.indexOf(before);
    return k >= 0 && gone(from.order[k + 1]) ? from.order[k + 1] : undefined;
  };
  let out = '';
  let beforeStandsFor: PMNode | null = null; // the original node `before` is or replaced
  doc.forEach((node, _o, i) => {
    const p = from.pieces.get(node);
    const stand = p ? node : (replaced(beforeStandsFor) ?? null);
    const sp = stand ? from.pieces.get(stand) : undefined;
    if (i === 0) out += stand && stand === from.first ? from.lead : '';
    else out += sp && sp.prev !== null && sp.prev === beforeStandsFor ? sp.gap : '\n\n';
    out += p ? p.src : serializer.serialize(richSchema.node('doc', null, [node])).replace(/\n+$/, '');
    beforeStandsFor = stand;
  });
  out += beforeStandsFor === from.last ? from.tail : from.tail.endsWith('\n') ? '\n' : '';
  return out;
}
