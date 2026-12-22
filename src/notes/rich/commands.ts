// The note's right-click menu (src/notes/FormatMenu.tsx) acting on the rich editor (option C, 18 Dec).
// Same commands as the Markdown editor's (src/notes/mdFormat.ts); they write the same Markdown.
import { lift, setBlockType, toggleMark, wrapIn } from 'prosemirror-commands';
import type { Mark, MarkType, Node as PMNode } from 'prosemirror-model';
import { liftListItem, sinkListItem, wrapInList } from 'prosemirror-schema-list';
import { undo } from 'prosemirror-history';
import { EditorState, Selection, TextSelection, type Command, type Transaction } from 'prosemirror-state';
import type { FormatCmd } from '../FormatMenu';
import { dateLabel, type LineStyle, type Mark as MdMark } from '../mdFormat';
import { COLORS, type ColorName } from '../noteColors';
import { richSchema as s } from './schema';

type Dispatch = (tr: Transaction) => void;

const MARKS: Record<string, MarkType> = {
  '**': s.marks.strong,
  '*': s.marks.em,
  '~~': s.marks.strike,
  '==': s.marks.highlight,
  '`': s.marks.code,
  '<u>': s.marks.underline,
};

/** Runs several commands one after another as one change (one undo step). */
function chain(state: EditorState, dispatch: Dispatch | undefined, cmds: Command[]): boolean {
  let cur = state;
  const steps: Transaction[] = [];
  for (const c of cmds) c(cur, (tr) => (steps.push(tr), (cur = cur.apply(tr))));
  if (!steps.length) return false;
  if (dispatch) {
    const tr = state.tr;
    for (const t of steps) for (const step of t.steps) tr.step(step);
    tr.setSelection(Selection.fromJSON(tr.doc, cur.selection.toJSON()));
    dispatch(tr.scrollIntoView());
  }
  return true;
}

/** Repeats a command while it changes something (out of nested lists and quotes). */
const whileWorks =
  (c: Command): Command =>
  (state, dispatch) => {
    let cur = state;
    let any = false;
    const trs: Transaction[] = [];
    for (let i = 0; i < 8 && c(cur, (tr) => (trs.push(tr), (cur = cur.apply(tr)))); i++) any = true;
    if (any && dispatch) {
      const tr = state.tr;
      for (const t of trs) for (const step of t.steps) tr.step(step);
      tr.setSelection(Selection.fromJSON(tr.doc, cur.selection.toJSON()));
      dispatch(tr);
    }
    return any;
  };

const toBody: Command[] = [whileWorks(liftListItem(s.nodes.list_item)), whileWorks(lift), setBlockType(s.nodes.paragraph)];

/** Ticks or unticks every list item the selection touches (null: a plain item). */
const setChecked =
  (checked: boolean | null): Command =>
  (state, dispatch) => {
    const tr = state.tr;
    state.doc.nodesBetween(state.selection.from, state.selection.to, (n, pos) => {
      if (n.type === s.nodes.list_item && n.attrs.checked !== checked) tr.setNodeMarkup(pos, null, { ...n.attrs, checked });
    });
    if (!tr.docChanged) return false;
    dispatch?.(tr);
    return true;
  };

function lineCommands(style: LineStyle): Command[] {
  switch (style) {
    case 'body':
      return toBody;
    case 'h1':
    case 'h2':
    case 'h3':
      return [...toBody, setBlockType(s.nodes.heading, { level: Number(style[1]) })];
    case 'bullet':
      return [...toBody, wrapInList(s.nodes.bullet_list), setChecked(null)];
    case 'number':
      return [...toBody, wrapInList(s.nodes.ordered_list)];
    case 'task':
      return [...toBody, wrapInList(s.nodes.bullet_list), setChecked(false)];
    case 'quote':
      return [...toBody, wrapIn(s.nodes.blockquote)];
  }
}

const removeMarks =
  (types: MarkType[]): Command =>
  (state, dispatch) => {
    const { from, to, empty } = state.selection;
    if (empty) return false;
    const tr = state.tr;
    for (const t of types) tr.removeMark(from, to, t);
    if (!tr.docChanged) return false;
    dispatch?.(tr);
    return true;
  };

const addMark =
  (type: MarkType, attrs: Record<string, string>): Command =>
  (state, dispatch) => {
    const { from, to, empty } = state.selection;
    if (empty) return false;
    dispatch?.(state.tr.addMark(from, to, type.create(attrs)));
    return true;
  };

function colorCommands(kind: 'text' | 'highlight', name: ColorName | null): Command[] {
  const c = COLORS.find((x) => x.name === name);
  if (kind === 'text') return [removeMarks([s.marks.text_color]), ...(c ? [addMark(s.marks.text_color, { color: c.text })] : [])];
  const off = removeMarks([s.marks.highlight, s.marks.mark_color]);
  if (!c) return [off];
  return [off, c.name === 'Yellow' ? addMark(s.marks.highlight, {}) : addMark(s.marks.mark_color, { background: c.highlight })];
}

/** Puts a block after the block the cursor is in, then a paragraph to keep typing in. */
const insertAfter =
  (node: PMNode): Command =>
  (state, dispatch) => {
    const $from = state.selection.$from;
    const at = $from.depth ? $from.after(1) : state.doc.content.size;
    const tr = state.tr.insert(at, [node, s.nodes.paragraph.create()]);
    tr.setSelection(TextSelection.create(tr.doc, at + node.nodeSize + 1));
    dispatch?.(tr.scrollIntoView());
    return true;
  };

const insertCallout: Command = (state, dispatch) =>
  chain(state, dispatch, [
    ...toBody,
    wrapIn(s.nodes.blockquote),
    (st, d) => {
      const $f = st.selection.$from;
      // Same paragraph, first line: Obsidian reads "> [!note]" followed directly by the text.
      d?.(st.tr.insertText('[!note]\n', $f.start()));
      return true;
    },
  ]);

const TABLE = '|  |  |\n| --- | --- |\n|  |  |';

/** The menu's command on the rich document; false for what the editor does itself (clipboard, links). */
export function runRich(cmd: FormatCmd, state: EditorState, dispatch?: Dispatch): boolean {
  if (typeof cmd === 'object') {
    if ('wrap' in cmd) return toggleMark(MARKS[cmd.wrap])(state, dispatch);
    if ('line' in cmd) return chain(state, dispatch, lineCommands(cmd.line));
    if ('kind' in cmd) return chain(state, dispatch, colorCommands(cmd.kind, cmd.color));
    switch (cmd.block) {
      case 'divider':
        return insertAfter(s.nodes.horizontal_rule.create())(state, dispatch);
      case 'table':
        return insertAfter(s.nodes.raw_block.create({ text: TABLE }))(state, dispatch);
      case 'code':
        return chain(state, dispatch, [...toBody, setBlockType(s.nodes.code_block)]);
      case 'callout':
        return insertCallout(state, dispatch);
      case 'date':
        dispatch?.(state.tr.insertText(dateLabel(new Date())).scrollIntoView());
        return true;
    }
  }
  if (cmd === 'indent') return sinkListItem(s.nodes.list_item)(state, dispatch);
  if (cmd === 'outdent') return liftListItem(s.nodes.list_item)(state, dispatch);
  if (cmd === 'undo') return undo(state, dispatch);
  if (cmd === 'clear') return removeMarks(Object.values(s.marks).filter((m) => m !== s.marks.link))(state, dispatch);
  return false;
}

/** The paragraph style under the cursor, for the menu's tick. */
export function lineStyleOfRich(state: EditorState): LineStyle {
  const $f = state.selection.$from;
  const block = $f.parent;
  if (block.type === s.nodes.heading) return block.attrs.level <= 1 ? 'h1' : block.attrs.level === 2 ? 'h2' : 'h3';
  for (let d = $f.depth; d > 0; d--) {
    const n = $f.node(d);
    if (n.type === s.nodes.list_item && n.attrs.checked !== null) return 'task';
    if (n.type === s.nodes.ordered_list) return 'number';
    if (n.type === s.nodes.bullet_list) return 'bullet';
    if (n.type === s.nodes.blockquote) return 'quote';
  }
  return 'body';
}

/** The marks every selected word has (or, with only a cursor, what is typed next), as their Markdown signs. */
export function marksOfRich(state: EditorState): MdMark[] {
  const { from, to, empty, $from } = state.selection;
  const on = (type: MarkType) => {
    if (empty) return !!type.isInSet(state.storedMarks ?? $from.marks());
    let any = false;
    let all = true;
    state.doc.nodesBetween(from, to, (n) => {
      if (!n.isText) return;
      any = true;
      if (!type.isInSet(n.marks)) all = false;
    });
    return any && all;
  };
  return (Object.keys(MARKS) as MdMark[]).filter((k) => on(MARKS[k]));
}

const nameOf = (kind: 'text' | 'highlight', hex: string) =>
  COLORS.find((c) => (kind === 'text' ? c.text : c.highlight) === hex.toUpperCase())?.name ?? null;

/** The selected words' colours, for the menu's ticks. */
export function colorsOfRich(state: EditorState): { text: ColorName | null; highlight: ColorName | null } {
  const { from, to, empty, $from } = state.selection;
  const marks: Mark[] = empty ? [...(state.storedMarks ?? $from.marks())] : [];
  if (!empty) state.doc.nodesBetween(from, to, (n) => void (n.isText && marks.push(...n.marks)));
  const text = marks.find((m) => m.type === s.marks.text_color);
  const hl = marks.find((m) => m.type === s.marks.highlight);
  const bg = marks.find((m) => m.type === s.marks.mark_color);
  return {
    text: text ? nameOf('text', text.attrs.color) : null,
    highlight: hl ? 'Yellow' : bg ? nameOf('highlight', bg.attrs.background) : null,
  };
}

/** What was typed as a web address, made usable: https:// added when left out; null when blank or not an address. */
export function webAddress(typed: string): string | null {
  const t = typed.trim();
  if (!t || /\s/.test(t) || t === 'https://' || t === 'http://') return null;
  return /^[a-z][a-z0-9+.-]*:/i.test(t) ? t : `https://${t}`;
}

/** Makes the selected words a link to `href`; with nothing selected, the address goes in as its own link. */
export function addWebLink(state: EditorState, dispatch: Dispatch, href: string): boolean {
  const { from, to, empty } = state.selection;
  const tr = empty ? state.tr.insertText(href, from, to) : state.tr;
  const end = empty ? from + href.length : to;
  tr.addMark(from, end, s.marks.link.create({ href }));
  // The cursor goes after the link, and what is typed next is plain text.
  dispatch(tr.setSelection(TextSelection.create(tr.doc, end)).removeStoredMark(s.marks.link).scrollIntoView());
  return true;
}
