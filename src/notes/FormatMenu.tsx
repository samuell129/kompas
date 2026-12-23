// The note's right-click menu (layout A, owner's pick 17 Dec, docs/mockups/note-format-menu.png):
// Cut, Copy, Paste; Format, Paragraph and Insert submenus; Link to a note, Web link; Select all.
// Same look as the ⋮ page menu. Commands write Markdown marks (src/notes/mdFormat.ts).
import { SymbolView } from 'expo-symbols';
import { useEffect, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { Modal } from '../ui/Modal';
import { pageZoom, useRealWindowSize } from '../ui/useWindowSize';
import { Pressable } from '../ui/Pressable';
import { useTheme } from '../ui/useTheme';
import { COLORS, setColor, type ColorKind, type ColorName } from './noteColors';
import {
  clearFormat,
  indentLines,
  insertBlock,
  setLineStyle,
  toggleWrap,
  webLink,
  type Block,
  type Edit,
  type LineStyle,
  type Mark,
  type Sel,
} from './mdFormat';
import { rowPress } from '../ui/press';

export type FormatCmd =
  | { wrap: Mark }
  | { line: LineStyle }
  | { block: Block }
  | { color: ColorName | null; kind: ColorKind }
  | 'clear'
  | 'webLink'
  | 'noteLink'
  | 'cut'
  | 'copy'
  | 'paste'
  | 'selectAll'
  | 'indent'
  | 'outdent'
  | 'undo';

/** The text change a command makes; null for the clipboard and Select all, which the editor does itself. */
export function runCommand(text: string, sel: Sel, cmd: FormatCmd): Edit | null {
  if (typeof cmd === 'object') {
    if ('wrap' in cmd) return toggleWrap(text, sel, cmd.wrap);
    if ('line' in cmd) return setLineStyle(text, sel, cmd.line);
    if ('kind' in cmd) return setColor(text, sel, cmd.kind, cmd.color);
    return insertBlock(text, sel, cmd.block);
  }
  if (cmd === 'clear') return clearFormat(text, sel);
  if (cmd === 'indent' || cmd === 'outdent') return indentLines(text, sel, cmd === 'indent' ? 1 : -1);
  if (cmd === 'webLink') return webLink(text, sel);
  if (cmd === 'noteLink') {
    // [[ opens the note list; the selected words become its search.
    const insert = '[[' + text.slice(sel.start, sel.end);
    const at = sel.start + insert.length;
    return { from: sel.start, to: sel.end, insert, sel: { start: at, end: at } };
  }
  return null;
}

const icon = (web: string, ios: string) => ({ ios, android: web, web }) as never;
type Row = {
  label: string;
  glyph?: [string, string];
  swatch?: ReactNode;
  a11y?: string;
  cmd?: FormatCmd;
  keys?: string;
  checked?: boolean;
};
const W = 232;
const SUB_W = 214;
const COLOR_W = 330; // Text and Highlight side by side

const FORMAT: Row[] = [
  { label: 'Bold', glyph: ['format_bold', 'bold'], cmd: { wrap: '**' }, keys: 'Ctrl+B' },
  { label: 'Italic', glyph: ['format_italic', 'italic'], cmd: { wrap: '*' }, keys: 'Ctrl+I' },
  { label: 'Underline', glyph: ['format_underlined', 'underline'], cmd: { wrap: '<u>' }, keys: 'Ctrl+U' },
  { label: 'Strikethrough', glyph: ['strikethrough_s', 'strikethrough'], cmd: { wrap: '~~' } },
  { label: 'Highlight', glyph: ['ink_highlighter', 'highlighter'], cmd: { wrap: '==' }, keys: 'Ctrl+Shift+H' },
  { label: 'Code', glyph: ['code', 'chevron.left.forwardslash.chevron.right'], cmd: { wrap: '`' } },
];
const PARAGRAPH: [LineStyle, string, [string, string]][] = [
  ['body', 'Body', ['notes', 'text.alignleft']],
  ['h1', 'Heading 1', ['format_h1', 'textformat.size.larger']],
  ['h2', 'Heading 2', ['format_h2', 'textformat.size']],
  ['h3', 'Heading 3', ['format_h3', 'textformat.size.smaller']],
  ['bullet', 'Bullet list', ['format_list_bulleted', 'list.bullet']],
  ['number', 'Numbered list', ['format_list_numbered', 'list.number']],
  ['task', 'Task list', ['checklist', 'checklist']],
  ['quote', 'Quote', ['format_quote', 'text.quote']],
];
const INSERT: Row[] = [
  { label: 'Table', glyph: ['table', 'tablecells'], cmd: { block: 'table' } },
  { label: 'Callout', glyph: ['lightbulb', 'lightbulb'], cmd: { block: 'callout' } },
  { label: 'Divider', glyph: ['horizontal_rule', 'minus'], cmd: { block: 'divider' } },
  { label: 'Code block', glyph: ['data_object', 'curlybraces'], cmd: { block: 'code' } },
  { label: 'Today’s date', glyph: ['calendar_today', 'calendar'], cmd: { block: 'date' } },
];
type Sub = 'format' | 'color' | 'paragraph' | 'insert';
/** Each submenu's name, width and height (a little generous), to place it before it is drawn. */
const SUBS: Record<Sub, { label: string; w: number; h: number }> = {
  format: { label: 'Format', w: SUB_W, h: 266 },
  color: { label: 'Color', w: COLOR_W, h: 400 },
  paragraph: { label: 'Paragraph', w: SUB_W, h: 306 },
  insert: { label: 'Insert', w: SUB_W, h: 188 },
};
const TUCK = 6; // a submenu starts this far under the menu's edge
const EDGE = 8;
const BACK_H = 40;

/** Where the menu opens: at the pointer, moved aside where the widest submenu would fit on neither side. */
function menuLeft(x: number, width: number): number {
  const left = Math.max(EDGE, Math.min(x, width - W - EDGE));
  const lastWithRoomRight = width - W - COLOR_W + TUCK - EDGE;
  const firstWithRoomLeft = COLOR_W - TUCK + EDGE;
  if (left <= lastWithRoomRight || left >= firstWithRoomLeft) return left;
  return left - lastWithRoomRight <= firstWithRoomLeft - left ? lastWithRoomRight : firstWithRoomLeft;
}

export function FormatMenu({
  at: pointer,
  lineStyle,
  colors = { text: null, highlight: null },
  onPick,
  onClose,
}: {
  at: { x: number; y: number };
  lineStyle: LineStyle;
  /** The selected words' colours, ticked in the Color submenu. */
  colors?: { text: ColorName | null; highlight: ColorName | null };
  onPick: (cmd: FormatCmd) => void;
  onClose: () => void;
}) {
  const t = useTheme();
  const win = useRealWindowSize();
  const at = { x: pointer.x / pageZoom(), y: pointer.y / pageZoom() };
  const [sub, setSub] = useState<{ which: Sub; y: number } | null>(null);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Too narrow for two menus side by side: a submenu takes the menu's place, with a way back.
  const narrow = win.width < W + COLOR_W - TUCK + 2 * EDGE;
  const left = narrow ? Math.max(EDGE, Math.min(at.x, win.width - W - EDGE)) : menuLeft(at.x, win.width);
  const top = Math.max(EDGE, Math.min(at.y, win.height - 372));
  const subBox = (which: Sub, y: number) => {
    const { w, h } = SUBS[which];
    const width = Math.min(w, win.width - 2 * EDGE);
    if (narrow)
      return { width, left: Math.min(left, win.width - width - EDGE), top: Math.max(EDGE, Math.min(top, win.height - h - BACK_H - EDGE)) };
    const right = left + W - TUCK;
    return {
      width,
      left: right + w + EDGE <= win.width ? right : left - w + TUCK,
      top: Math.max(EDGE, Math.min(top + y - 5, win.height - h - EDGE)),
    };
  };

  const pick = (cmd: FormatCmd) => {
    onClose();
    onPick(cmd);
  };
  const box = [styles.list, { backgroundColor: t.dark ? '#2c2c2e' : '#ffffff', borderColor: t.line, shadowColor: '#000000' }];
  const rule = (key: string) => <View key={key} style={[styles.rule, { backgroundColor: t.line }]} />;
  const row = (r: Row & { onPress?: () => void; right?: ReactNode; open?: Sub }) => (
    <Pressable
      key={r.label}
      accessibilityRole="menuitem"
      accessibilityLabel={r.a11y ?? r.label}
      accessibilityState={{ checked: r.checked, expanded: r.open ? sub?.which === r.open : undefined }}
      onPress={r.onPress ?? (r.cmd ? () => pick(r.cmd!) : undefined)}
      style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [
        styles.item,
        (hovered || (r.open && sub?.which === r.open)) && { backgroundColor: t.glass2 },
        rowPress(pressed, 0),
      ]}
    >
      {r.swatch ?? (r.glyph && <SymbolView name={icon(...r.glyph)} tintColor={t.ink} size={17} />)}
      <Text numberOfLines={1} style={[styles.label, { color: t.ink }]}>
        {r.label}
      </Text>
      {r.keys && <Text style={[styles.kbd, { color: t.mute, borderColor: t.line }]}>{r.keys}</Text>}
      {r.right}
      {r.checked && <SymbolView name={icon('check', 'checkmark')} tintColor={t.link} size={16} />}
    </Pressable>
  );
  const [rowY, setRowY] = useState<Record<Sub, number>>({ format: 150, color: 184, paragraph: 218, insert: 252 });
  const opener = (which: Sub, label: string, glyph: [string, string]) => {
    const open = () => setSub({ which, y: rowY[which] });
    return (
      <View
        key={label}
        onPointerEnter={Platform.OS === 'web' && !narrow ? open : undefined}
        onLayout={(e) => {
          const y = e.nativeEvent.layout.y;
          setRowY((m) => (m[which] === y ? m : { ...m, [which]: y }));
        }}
      >
        {row({
          label,
          glyph,
          open: which,
          onPress: open, // never closes: the pointer arriving has already opened it
          right: <SymbolView name={icon('chevron_right', 'chevron.right')} tintColor={t.mute} size={14} />,
        })}
      </View>
    );
  };
  // Rows without a submenu close an open one when the pointer reaches them.
  const plain = (r: Row) => (
    <View key={r.label} onPointerEnter={Platform.OS === 'web' ? () => setSub(null) : undefined}>
      {row(r)}
    </View>
  );

  return (
    <Modal transparent visible animationType="none" onRequestClose={onClose}>
      <Pressable accessibilityLabel="Close formatting menu" onPress={onClose} style={StyleSheet.absoluteFill} />
      {!(narrow && sub) && (
        <View testID="format-menu" accessibilityRole="menu" style={[box, styles.abs, { left, top, width: W }]}>
          {plain({ label: 'Cut', glyph: ['content_cut', 'scissors'], cmd: 'cut', keys: 'Ctrl+X' })}
          {plain({ label: 'Copy', glyph: ['content_copy', 'doc.on.doc'], cmd: 'copy', keys: 'Ctrl+C' })}
          {plain({ label: 'Paste', glyph: ['content_paste', 'doc.on.clipboard'], cmd: 'paste', keys: 'Ctrl+V' })}
          {rule('r1')}
          {opener('format', 'Format', ['format_bold', 'bold'])}
          {opener('color', 'Color', ['palette', 'paintpalette'])}
          {opener('paragraph', 'Paragraph', ['format_paragraph', 'paragraphsign'])}
          {opener('insert', 'Insert', ['add', 'plus'])}
          {rule('r2')}
          {plain({ label: 'Link to a note…', glyph: ['link', 'link'], cmd: 'noteLink', keys: '[[' })}
          {plain({ label: 'Web link…', glyph: ['open_in_new', 'arrow.up.right.square'], cmd: 'webLink', keys: 'Ctrl+K' })}
          {rule('r3')}
          {plain({ label: 'Select all', glyph: ['select_all', 'selection.pin.in.out'], cmd: 'selectAll', keys: 'Ctrl+A' })}
        </View>
      )}
      {sub && (
        <View testID="format-submenu" accessibilityRole="menu" style={[box, styles.abs, subBox(sub.which, sub.y)]}>
          {narrow && (
            <>
              {row({ label: SUBS[sub.which].label, a11y: 'Back', glyph: ['chevron_left', 'chevron.left'], onPress: () => setSub(null) })}
              {rule('back')}
            </>
          )}
          {sub.which === 'color' && (
            <View style={styles.colorCols}>
              {(['text', 'highlight'] as const).map((kind) => (
                <View key={kind} style={styles.colorCol}>
                  <Text style={[styles.colorHead, { color: t.mute }]}>{kind === 'text' ? 'Text' : 'Highlight'}</Text>
                  {[null, ...COLORS].map((c) =>
                    row({
                      label: c ? c.name : kind === 'text' ? 'Default' : 'None',
                      a11y: c
                        ? `${kind === 'text' ? 'Text color' : 'Highlight'} ${c.name}`
                        : kind === 'text'
                          ? 'Default text color'
                          : 'No highlight',
                      checked: (c?.name ?? null) === colors[kind],
                      cmd: { color: c?.name ?? null, kind },
                      swatch:
                        kind === 'text' ? (
                          <Text style={[styles.swatchA, { color: c ? (t.dark ? c.text : c.textLight) : t.ink, borderColor: t.line }]}>
                            A
                          </Text>
                        ) : (
                          <View style={[styles.swatch, { backgroundColor: c ? c.highlight : 'transparent', borderColor: t.line }]} />
                        ),
                    }),
                  )}
                </View>
              ))}
            </View>
          )}
          {sub.which === 'format' && (
            <>
              {FORMAT.map(row)}
              {rule('f1')}
              {row({ label: 'Clear formatting', glyph: ['format_clear', 'eraser'], cmd: 'clear' })}
            </>
          )}
          {sub.which === 'paragraph' &&
            PARAGRAPH.flatMap(([style, label, glyph], i) => [
              ...(i === 4 || i === 7 ? [rule(`p${i}`)] : []),
              row({ label, glyph, cmd: { line: style }, checked: style === lineStyle }),
            ])}
          {sub.which === 'insert' && INSERT.map(row)}
        </View>
      )}
    </Modal>
  );
}

const styles = StyleSheet.create({
  abs: { position: 'absolute' },
  list: {
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 5,
    shadowOpacity: 0.22,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 34, paddingHorizontal: 12, marginHorizontal: 5, borderRadius: 7 },
  label: { flex: 1, fontSize: 14 },
  kbd: { fontSize: 11, borderWidth: StyleSheet.hairlineWidth, borderRadius: 4, paddingHorizontal: 5, paddingVertical: 1 },
  colorCols: { flexDirection: 'row' },
  colorCol: { flex: 1 },
  colorHead: { fontSize: 11, fontWeight: '600', paddingHorizontal: 17, paddingTop: 4, paddingBottom: 3 },
  swatch: { width: 17, height: 17, borderRadius: 4, borderWidth: StyleSheet.hairlineWidth },
  swatchA: {
    width: 17,
    height: 17,
    borderRadius: 4,
    borderWidth: StyleSheet.hairlineWidth,
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 16,
  },
  rule: { height: StyleSheet.hairlineWidth, marginVertical: 5, marginHorizontal: 12 },
});
