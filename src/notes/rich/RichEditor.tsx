'use dom';
// The note's rich text editor (option C, owner 18 Dec): the note looks like its preview and is typed in
// directly. A DOM component: on the web it renders in the page; on the phone Expo runs it in a web view.
// The note stays Markdown (markdownDoc.ts): untouched blocks are written back exactly as they were.
import { useDOMImperativeHandle, type DOMImperativeFactory } from 'expo/dom';
import { baseKeymap, chainCommands, exitCode, selectAll, setBlockType, toggleMark } from 'prosemirror-commands';
import { history, redo, undo } from 'prosemirror-history';
import { InputRule, inputRules, textblockTypeInputRule, wrappingInputRule } from 'prosemirror-inputrules';
import { keymap } from 'prosemirror-keymap';
import { liftListItem, sinkListItem, splitListItem } from 'prosemirror-schema-list';
import { EditorState, Plugin, TextSelection, type Transaction } from 'prosemirror-state';
import { Decoration, DecorationSet, EditorView } from 'prosemirror-view';
import { useEffect, useLayoutEffect, useRef, useState, type Ref } from 'react';
import type { BarState } from '../FormatBar';
import type { FormatCmd } from '../FormatMenu';
import type { LineStyle } from '../mdFormat';
import { COLORS, type ColorName } from '../noteColors';
import { bareLinks, relink } from './bareLinks';
import { addWebLink, colorsOfRich, lineStyleOfRich, marksOfRich, runRich, webAddress } from './commands';
import { parseMarkdown, serializeDoc, type ParsedNote } from './markdownDoc';
import { richSchema as s } from './schema';
import { createImageView } from './remoteImage';
import { opensOnClick } from './linkClick';

export interface RichRef extends DOMImperativeFactory {
  /** A FormatCmd as JSON (refs across the web view carry plain values only). */
  /** quiet: without taking the focus, so the phone's keyboard stays away while a panel is open. */
  exec: (cmd: unknown, quiet?: unknown) => void;
  insertNoteLink: (title: unknown, id: unknown) => void;
  focus: () => void;
  blur: () => void;
}

export type RichPalette = { ink: string; mute: string; link: string; line: string; glass: string; accent: string; code: string };
export type RichMenu = { x: number; y: number; lineStyle: LineStyle; colors: { text: ColorName | null; highlight: ColorName | null } };

type Props = {
  ref?: Ref<RichRef>;
  dom?: import('expo/dom').DOMProps;
  /** The note's Markdown; read again only when docKey changes (a change made elsewhere, e.g. by sync). */
  value: string;
  docKey: number;
  editable: boolean;
  /** A page meant for reading: this text size in px, with roomier lines. */
  textSize?: number;
  dark: boolean;
  palette: RichPalette;
  onChange: (markdown: string) => void;
  onMenu: (menu: RichMenu) => void;
  onOpenLink: (href: string) => void;
  /** The words typed after [[ (null when no link is being typed). */
  onLinkQuery: (query: string | null) => void;
  /** Arrow keys, Enter and Escape while the [[ list is open. */
  onLinkKey: (key: 'up' | 'down' | 'enter' | 'escape') => void;
  /** The text is being typed in (the phone's format bar shows). */
  onFocusChange?: (focused: boolean) => void;
  /** The formatting at the cursor, for the phone's format bar; sent when it changes. */
  onState?: (state: BarState) => void;
  /** A formatting panel has the keyboard's place: the selected words stay marked without the focus. */
  hold?: boolean;
};

/** The selection drawn by the editor itself: the browser shows none in a text without the focus. */
function heldSelection(state: EditorState): DecorationSet {
  const { from, to, empty } = state.selection;
  if (!empty) return DecorationSet.create(state.doc, [Decoration.inline(from, to, { class: 'kr-held' })]);
  const caret = () => {
    const el = document.createElement('span');
    el.className = 'kr-caret';
    return el;
  };
  return DecorationSet.create(state.doc, [Decoration.widget(from, caret, { side: -1 })]);
}

const barStateOf = (state: EditorState): BarState => ({
  lineStyle: lineStyleOfRich(state),
  marks: marksOfRich(state),
  colors: colorsOfRich(state),
  empty: state.selection.empty,
});

const LINK_QUERY = /\[\[([^\]\n]{0,60})$/;

function linkQueryAt(state: EditorState): string | null {
  const { $from, empty } = state.selection;
  if (!empty || !$from.parent.isTextblock) return null;
  const before = $from.parent.textBetween(0, $from.parentOffset, undefined, '￼');
  return before.match(LINK_QUERY)?.[1] ?? null;
}

function rules() {
  return inputRules({
    rules: [
      textblockTypeInputRule(/^(#{1,6})\s$/, s.nodes.heading, (m) => ({ level: m[1].length })),
      wrappingInputRule(/^\s*>\s$/, s.nodes.blockquote),
      wrappingInputRule(/^\s*([-+*])\s$/, s.nodes.bullet_list, (m) => ({ bullet: m[1] === '+' ? '-' : m[1] })),
      wrappingInputRule(
        /^(\d+)\.\s$/,
        s.nodes.ordered_list,
        (m) => ({ order: +m[1] }),
        (m, n) => n.childCount + n.attrs.order === +m[1],
      ),
      textblockTypeInputRule(/^```$/, s.nodes.code_block),
      // "[ ] " at the start of a list item makes it a task.
      new InputRule(/^\[( |x)\]\s$/, (state, m, start, end) => {
        const $s = state.doc.resolve(start);
        const item = $s.node($s.depth - 1);
        if (!item || item.type !== s.nodes.list_item) return null;
        return state.tr.delete(start, end).setNodeMarkup($s.before($s.depth - 1), null, { ...item.attrs, checked: m[1] === 'x' });
      }),
    ],
  });
}

export default function RichEditor({ ref, ...props }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const parsed = useRef<ParsedNote | null>(null);
  const linkOpen = useRef(false);
  const live = useRef(props);
  useLayoutEffect(() => {
    live.current = props;
  });

  const emitLinkQuery = (state: EditorState) => {
    const q = linkQueryAt(state);
    if (q !== null || linkOpen.current) live.current.onLinkQuery(q);
    linkOpen.current = q !== null;
  };

  const sentState = useRef('');
  const emitState = (state: EditorState) => {
    if (!live.current.onState) return;
    const next = barStateOf(state);
    const key = JSON.stringify(next);
    if (key === sentState.current) return;
    sentState.current = key;
    live.current.onState(next);
  };

  /** Scrolls the cursor into what is seen of the note (the keyboard or a panel has just taken some of it). */
  const reveal = () => {
    const v = view.current;
    const box = host.current?.parentElement;
    if (!v || !box) return;
    const at = v.coordsAtPos(v.state.selection.head);
    const seen = box.getBoundingClientRect();
    if (at.bottom > seen.bottom - 12) box.scrollTop += at.bottom - seen.bottom + 12;
    else if (at.top < seen.top + 4) box.scrollTop -= seen.top + 4 - at.top;
  };

  const makeState = (markdown: string) => {
    parsed.current = parseMarkdown(markdown);
    return EditorState.create({
      doc: parsed.current.doc,
      plugins: [
        rules(),
        keymap({
          // While the [[ list is open its keys go to the list.
          ArrowUp: () => linkKey('up'),
          ArrowDown: () => linkKey('down'),
          Enter: (st, d) => linkKey('enter') || chainCommands(exitCode, splitListItem(s.nodes.list_item))(st, d),
          Escape: () => linkKey('escape'),
          'Mod-z': undo,
          'Mod-y': redo,
          'Mod-Shift-z': redo,
          'Mod-b': toggleMark(s.marks.strong),
          'Mod-i': toggleMark(s.marks.em),
          'Mod-u': toggleMark(s.marks.underline),
          'Mod-Shift-h': toggleMark(s.marks.highlight),
          'Mod-k': () => (exec('webLink'), true),
          Tab: sinkListItem(s.nodes.list_item),
          'Shift-Tab': liftListItem(s.nodes.list_item),
          'Shift-Enter': (st, d) => {
            d?.(st.tr.replaceSelectionWith(s.nodes.hard_break.create()).scrollIntoView());
            return true;
          },
          'Mod-Alt-0': setBlockType(s.nodes.paragraph),
        }),
        keymap(baseKeymap),
        history(),
        bareLinks(),
        new Plugin({
          props: {
            // An empty note shows where to start.
            attributes: (st: EditorState): Record<string, string> =>
              st.doc.childCount === 1 && st.doc.firstChild!.content.size === 0 ? { class: 'kr-empty' } : {},
          },
        }),
      ],
    });
  };

  const linkKey = (key: 'up' | 'down' | 'enter' | 'escape') => {
    if (!linkOpen.current) return false;
    live.current.onLinkKey(key);
    if (key === 'escape') linkOpen.current = false;
    return true;
  };

  const [askLink, setAskLink] = useState(false);
  const asking = useRef(false);
  const closeLink = (typed: string | null) => {
    // Enter closes the field and moves focus back to the text, which also blurs the field: act once.
    if (!asking.current) return;
    asking.current = false;
    setAskLink(false);
    const v = view.current;
    if (!v) return;
    const href = typed === null ? null : webAddress(typed);
    if (href) addWebLink(v.state, v.dispatch, href);
    v.focus();
  };

  const exec = (cmd: FormatCmd, quiet = false) => {
    const v = view.current;
    if (!v) return;
    if (!quiet) v.focus();
    if (runRich(cmd, v.state, v.dispatch)) {
      if (quiet) reveal();
      return;
    }
    if (cmd === 'selectAll') selectAll(v.state, v.dispatch);
    else if (cmd === 'cut' || cmd === 'copy') document.execCommand(cmd);
    else if (cmd === 'paste')
      void navigator.clipboard
        ?.readText()
        .then((text) => text && v.dispatch(v.state.tr.insertText(text).scrollIntoView()))
        .catch(() => undefined);
    else if (cmd === 'noteLink') {
      const { from, to } = v.state.selection;
      const words = v.state.doc.textBetween(from, to);
      v.dispatch(v.state.tr.insertText('[[' + words, from, to));
    } else if (cmd === 'webLink') {
      // A small field above the text, not window.prompt(): the PC app and the phone's web view have no prompt().
      asking.current = true;
      setAskLink(true);
    }
  };

  useDOMImperativeHandle(
    ref as Ref<RichRef>,
    () => ({
      exec: (cmd: unknown, quiet?: unknown) => exec(JSON.parse(String(cmd)) as FormatCmd, quiet === true),
      focus: () => view.current?.focus(),
      blur: () => view.current?.dom.blur(),
      insertNoteLink: (titleArg: unknown, idArg: unknown) => {
        const title = String(titleArg);
        const id = String(idArg);
        const v = view.current;
        if (!v) return;
        const { $from } = v.state.selection;
        const before = $from.parent.textBetween(0, $from.parentOffset, undefined, '￼');
        const m = before.match(LINK_QUERY);
        const start = m ? $from.pos - m[0].length : $from.pos;
        const link = s.marks.link.create({ href: `note:${id}` });
        const tr = v.state.tr.replaceWith(start, $from.pos, s.text(title, [link]));
        tr.setSelection(TextSelection.create(tr.doc, start + title.length)).setStoredMarks([]);
        v.dispatch(tr.scrollIntoView());
        v.focus();
      },
    }),
    [],
  );

  // The editor, made once.
  useEffect(() => {
    if (!host.current) return;
    const v = new EditorView(host.current, {
      state: makeState(live.current.value),
      editable: () => live.current.editable,
      nodeViews: { image: createImageView() },
      dispatchTransaction(tr: Transaction) {
        const next = v.state.apply(tr);
        v.updateState(next);
        if (tr.docChanged && parsed.current) live.current.onChange(serializeDoc(next.doc, parsed.current));
        if (tr.docChanged || tr.selectionSet) emitLinkQuery(next);
        emitState(next);
      },
      handleClick(vw, _pos, event) {
        const a = (event.target as HTMLElement).closest?.('a');
        const href = a?.getAttribute('href') ?? '';
        if (a && opensOnClick(href, { editable: live.current.editable, modifier: event.ctrlKey || event.metaKey })) {
          event.preventDefault();
          live.current.onOpenLink(href);
          return true;
        }
        return false;
      },
      handleDOMEvents: {
        focus(vw) {
          emitState(vw.state);
          live.current.onFocusChange?.(true);
          return false;
        },
        blur() {
          live.current.onFocusChange?.(false);
          return false;
        },
        // A word composed by the keyboard is done: an address in it can become a link (after the editor has read it).
        compositionend() {
          setTimeout(() => view.current && !view.current.composing && view.current.dispatch(relink(view.current.state)), 60);
          return false;
        },
        // Underline in the iPhone's own text menu: the editor's mark, so it is saved.
        beforeinput(vw, event) {
          if ((event as InputEvent).inputType !== 'formatUnderline') return false;
          event.preventDefault();
          return toggleMark(s.marks.underline)(vw.state, vw.dispatch);
        },
        // A task's box sits in the item's left padding: clicking it ticks the task.
        mousedown(vw, event) {
          const li = (event.target as HTMLElement).closest?.('li.task');
          if (!li || !live.current.editable) return false;
          if (event.clientX - li.getBoundingClientRect().left > 22) return false;
          const pos = vw.posAtDOM(li, 0) - 1;
          const node = vw.state.doc.nodeAt(pos);
          if (!node || node.type !== s.nodes.list_item) return false;
          event.preventDefault();
          vw.dispatch(vw.state.tr.setNodeMarkup(pos, null, { ...node.attrs, checked: !node.attrs.checked }));
          return true;
        },
        contextmenu(vw, event) {
          if (!live.current.editable) return false;
          event.preventDefault();
          live.current.onMenu({ x: event.clientX, y: event.clientY, lineStyle: lineStyleOfRich(vw.state), colors: colorsOfRich(vw.state) });
          return true;
        },
      },
    });
    view.current = v;
    const box = host.current.parentElement;
    let later: ReturnType<typeof setTimeout> | undefined;
    const sized =
      box && typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            // A moment later: a tap gives the text the focus before it puts the cursor there.
            clearTimeout(later);
            later = setTimeout(() => (v.hasFocus() || live.current.hold) && reveal(), 120);
          })
        : null;
    if (box) sized?.observe(box);
    return () => {
      sized?.disconnect();
      clearTimeout(later);
      v.destroy();
      view.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A change made elsewhere (sync, the Markdown view): read the note again.
  const { docKey, editable } = props;
  const seenKey = useRef(docKey);
  useEffect(() => {
    if (seenKey.current === docKey || !view.current) return;
    seenKey.current = docKey;
    view.current.updateState(makeState(live.current.value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docKey]);

  useEffect(() => {
    view.current?.setProps({ editable: () => editable });
  }, [editable]);

  const hold = props.hold === true;
  useEffect(() => {
    view.current?.setProps({ decorations: hold ? heldSelection : () => null });
  }, [hold]);

  return (
    <div
      className={`kr ${props.dark ? 'kr-dark' : 'kr-light'}`}
      style={{ height: '100%', overflowY: 'auto', display: 'flex', flexDirection: 'column' }}
    >
      <style>{css(props.palette, props.dark) + (props.textSize ? readingCss(props.textSize) : '')}</style>
      {askLink && (
        <div className="kr-ask">
          <input
            aria-label="Web address"
            placeholder="Web address, then Enter"
            autoFocus
            type="url"
            onKeyDown={(e) => {
              // preventDefault: focus moves back to the text during this key, and the browser would
              // otherwise apply the Enter there, over the words just linked.
              if (e.key === 'Enter') {
                e.preventDefault();
                closeLink(e.currentTarget.value);
              } else if (e.key === 'Escape') {
                e.preventDefault();
                closeLink(null);
              }
            }}
            onBlur={(e) => closeLink(e.currentTarget.value)}
          />
        </div>
      )}
      {/* The text fills the page, so a click anywhere under a short note starts writing. */}
      <div ref={host} className="kr-page" />
    </div>
  );
}

const readingCss = (px: number): string => `
.kr{font-size:${px}px;line-height:1.62}
.kr p,.kr ul,.kr ol,.kr blockquote{margin-bottom:.85em}
.kr h1{font-size:1.4em;margin:1.1em 0 .4em}
.kr h2{font-size:1.2em;margin:1.1em 0 .4em}
.kr h3,.kr h4,.kr h5,.kr h6{font-size:1.05em;margin:1em 0 .3em}
.kr .ProseMirror>:first-child{margin-top:0}
.kr blockquote>:last-child{margin-bottom:0}
`;

function css(p: RichPalette, dark: boolean): string {
  // Saved colours are the shades readable on dark; light mode shows the deeper shade (as Preview did).
  const light = dark ? '' : COLORS.map((c) => `.kr span[data-color="${c.text}"]{color:${c.textLight}!important}`).join('\n');
  return `
html,body{margin:0;background:transparent}
.kr{color:${p.ink};font-family:-apple-system,"Segoe UI Variable Text","Segoe UI",system-ui,sans-serif;font-size:16px;line-height:1.55;-webkit-text-size-adjust:100%}
.kr-page{flex:1 0 auto;display:flex;flex-direction:column}
.kr .ProseMirror{outline:none;padding:4px 16px 40px;flex:1 0 auto;white-space:pre-wrap;word-wrap:break-word;caret-color:${p.accent}}
.kr .ProseMirror.kr-empty>p:first-child::before{content:"Start writing…";color:${p.mute};pointer-events:none;float:left;height:0}
.kr p{margin:0 0 8px}
.kr h1{font-size:28px;font-weight:700;letter-spacing:-.01em;margin:10px 0 6px;line-height:1.2}
.kr h2{font-size:22px;font-weight:700;margin:14px 0 4px;line-height:1.25}
.kr h3{font-size:18px;font-weight:700;margin:12px 0 2px}
.kr h4,.kr h5,.kr h6{font-size:16px;font-weight:700;margin:10px 0 2px}
.kr-ask{position:sticky;top:0;z-index:2;padding:6px 16px}\n.kr-ask input{width:100%;box-sizing:border-box;font:inherit;font-size:15px;color:${p.ink};background:${p.glass};border:1px solid ${p.line};border-radius:8px;padding:7px 10px;outline:none}\n.kr-ask input:focus-visible{border-color:${p.accent}}\n.kr a{color:${p.link};text-decoration:none;cursor:text}
.kr a:hover{text-decoration:underline}
.kr ul,.kr ol{margin:0 0 8px;padding-left:24px}
.kr li>p{margin:0 0 2px}
.kr li.task{list-style:none;position:relative;margin-left:-22px;padding-left:24px}
.kr li.task::before{content:"";position:absolute;left:1px;top:.28em;width:15px;height:15px;border-radius:4px;border:1.5px solid ${p.mute};box-sizing:border-box;cursor:pointer}
.kr li.task[data-checked="true"]::before{background:${p.accent};border-color:${p.accent}}
.kr li.task[data-checked="true"]::after{content:"";position:absolute;left:6px;top:calc(.28em + 2px);width:4px;height:8px;border:solid #fff;border-width:0 2px 2px 0;transform:rotate(45deg);pointer-events:none}
.kr li.task[data-checked="true"]>p{color:${p.mute};text-decoration:line-through}
.kr blockquote{margin:0 0 8px;padding:2px 0 2px 12px;border-left:3px solid ${p.line};color:${p.ink}}
.kr pre{background:${p.code};border-radius:8px;padding:10px 12px;margin:0 0 8px;overflow-x:auto;font:13.5px/1.5 ui-monospace,"Cascadia Mono",Consolas,monospace;white-space:pre}
.kr code{background:${p.code};border-radius:4px;padding:1px 4px;font:.9em ui-monospace,"Cascadia Mono",Consolas,monospace}
.kr pre code{background:none;padding:0}
.kr pre.raw{border:1px dashed ${p.line};color:${p.mute};cursor:default;user-select:text}
.kr u{text-decoration:underline;text-underline-offset:2px}
.kr .kr-held{background:${dark ? 'rgba(10,132,255,.45)' : 'rgba(10,132,255,.25)'};border-radius:2px}
.kr .kr-caret{display:inline-block;width:2px;height:1.1em;margin:0 -1px;vertical-align:-.18em;background:${p.accent}}
.kr mark.hl{background:${dark ? 'rgba(255,214,10,0.35)' : 'rgba(255,214,10,0.55)'};color:inherit;border-radius:2px}
.kr mark[data-bg]{color:inherit;border-radius:2px}
.kr hr{border:none;border-top:1px solid ${p.line};margin:14px 0}
.kr img{max-width:100%;border-radius:8px}
.kr .ProseMirror-selectednode{outline:2px solid ${p.accent};outline-offset:2px}
${light}
`;
}
