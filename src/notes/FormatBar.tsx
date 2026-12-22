// The phone's format bar (owner's pick A, 22 Dec, docs/mockups/note-format-phone.png). A phone has no right-click
// and a web page can't add to iOS's own text menu, so the PC menu's commands sit in a bar above the keyboard.
// Aa, the palette and + open a panel in the keyboard's place. iOS's own strip with Done stays under the bar:
// only a native app can take it away.
import { SymbolView } from 'expo-symbols';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useWindowSize } from '../ui/useWindowSize';
import { Pressable } from '../ui/Pressable';
import { BodyPortal } from '../ui/BodyPortal';
import { useTheme } from '../ui/useTheme';
import type { FormatCmd } from './FormatMenu';
import type { LineStyle, Mark } from './mdFormat';
import { COLORS, type ColorKind, type ColorName } from './noteColors';
import { rowPress, shrink } from '../ui/press';

export type BarPanel = 'format' | 'color' | 'insert';
export type BarState = {
  lineStyle: LineStyle;
  marks: Mark[];
  colors: { text: ColorName | null; highlight: ColorName | null };
  /** Only a cursor, no selected words. */
  empty: boolean;
};

type Glyph = [web: string, ios: string];
const symbol = ([web, ios]: Glyph) => ({ ios, android: web, web }) as never;

const HEADINGS: { style: LineStyle; label: string; size: number }[] = [
  { style: 'h1', label: 'Heading 1', size: 17 },
  { style: 'h2', label: 'Heading 2', size: 15.5 },
  { style: 'h3', label: 'Heading 3', size: 14 },
  { style: 'body', label: 'Body', size: 15.5 },
];
const MARKS: { mark: Mark; label: string; glyph: Glyph }[] = [
  { mark: '**', label: 'Bold', glyph: ['format_bold', 'bold'] },
  { mark: '*', label: 'Italic', glyph: ['format_italic', 'italic'] },
  { mark: '<u>', label: 'Underline', glyph: ['format_underlined', 'underline'] },
  { mark: '~~', label: 'Strikethrough', glyph: ['strikethrough_s', 'strikethrough'] },
  { mark: '`', label: 'Code', glyph: ['code', 'chevron.left.forwardslash.chevron.right'] },
];
const BULLET: Line = { style: 'bullet', label: 'Bullet list', glyph: ['format_list_bulleted', 'list.bullet'] };
const TASK: Line = { style: 'task', label: 'Task list', glyph: ['checklist', 'checklist'] };
type Line = { style: LineStyle; label: string; glyph: Glyph };
const LINES: Line[] = [
  BULLET,
  { style: 'number', label: 'Numbered list', glyph: ['format_list_numbered', 'list.number'] },
  TASK,
  { style: 'quote', label: 'Quote', glyph: ['format_quote', 'text.quote'] },
];
const INSERT: { label: string; glyph: Glyph; cmd: FormatCmd }[] = [
  { label: 'Link to a note', glyph: ['description', 'doc.text'], cmd: 'noteLink' },
  { label: 'Web link', glyph: ['link', 'link'], cmd: 'webLink' },
  { label: 'Table', glyph: ['table', 'tablecells'], cmd: { block: 'table' } },
  { label: 'Callout', glyph: ['lightbulb', 'lightbulb'], cmd: { block: 'callout' } },
  { label: 'Divider', glyph: ['horizontal_rule', 'minus'], cmd: { block: 'divider' } },
  { label: 'Code block', glyph: ['data_object', 'curlybraces'], cmd: { block: 'code' } },
  { label: 'Today’s date', glyph: ['calendar_today', 'calendar'], cmd: { block: 'date' } },
];
const TITLES: Record<BarPanel, string> = { format: 'Format', color: 'Color', insert: 'Insert' };

/** What goes into the text at the cursor and is typed on from there: the keyboard comes back for it. */
export const wantsKeyboard = (cmd: FormatCmd) => cmd === 'noteLink' || cmd === 'webLink' || (typeof cmd === 'object' && 'block' in cmd);

export function FormatBar({
  state,
  panel,
  onPanel,
  onPick,
  onHide,
  bottom,
  foot = 0,
  onHeight,
}: {
  state: BarState;
  panel: BarPanel | null;
  onPanel: (p: BarPanel | null) => void;
  onPick: (cmd: FormatCmd) => void;
  /** Hides the keyboard (and the bar with it). */
  onHide: () => void;
  /** How far above the page's foot: the keyboard's height. */
  bottom: number;
  /** The phone's home indicator, kept clear when no keyboard covers it. */
  foot?: number;
  onHeight?: (h: number) => void;
}) {
  const t = useTheme();
  const small = useWindowSize().width < 360; // the four headings must fit in one row
  const sheet = t.dark ? '#2c2c2e' : '#f2f2f7';
  const cell = t.dark ? '#3a3a3c' : '#ffffff';
  const inList = state.lineStyle === 'bullet' || state.lineStyle === 'number' || state.lineStyle === 'task';
  // Tapping a style that is on turns the line back to body text.
  const line = (style: LineStyle) => onPick({ line: style === state.lineStyle ? 'body' : style });

  const button = (x: {
    label: string;
    onPress: () => void;
    on?: boolean;
    off?: boolean;
    style?: StyleProp<ViewStyle>;
    children: (ink: string) => ReactNode;
  }) => (
    <Pressable
      key={x.label}
      accessibilityRole="button"
      accessibilityLabel={x.label}
      accessibilityState={{ selected: !!x.on, disabled: !!x.off }}
      disabled={x.off}
      onPress={x.onPress}
      style={({ pressed }) => [x.style, x.on && { backgroundColor: t.fill }, x.off && { opacity: 0.35 }, shrink(pressed)]}
    >
      {x.children(x.on ? t.onFill : t.ink)}
    </Pressable>
  );
  const glyph = (g: Glyph, size = 22) => {
    const Glyphed = (ink: string) => <SymbolView name={symbol(g)} tintColor={ink} size={size} />;
    return Glyphed;
  };
  const tool = (label: string, g: Glyph, onPress: () => void, on = false) =>
    button({ label, on, onPress, style: styles.tool, children: glyph(g) });
  const opener = (p: BarPanel) => () => onPanel(panel === p ? null : p);
  const swatches = (kind: ColorKind) => (
    <View style={styles.swatches}>
      {[null, ...COLORS].map((c) => {
        const text = kind === 'text';
        const on = !state.empty && (c?.name ?? null) === state.colors[kind];
        return (
          <Pressable
            key={c?.name ?? 'none'}
            accessibilityRole="button"
            accessibilityLabel={c ? `${text ? 'Text color' : 'Highlight'} ${c.name}` : text ? 'Default text color' : 'No highlight'}
            accessibilityState={{ selected: on, disabled: state.empty }}
            disabled={state.empty}
            onPress={() => onPick({ color: c?.name ?? null, kind })}
            style={({ pressed }) => [
              styles.swatch,
              { backgroundColor: cell, borderColor: on ? t.fill : 'transparent' },
              state.empty && { opacity: 0.35 },
              shrink(pressed),
            ]}
          >
            {!text && c && <View style={[StyleSheet.absoluteFill, styles.tint, { backgroundColor: c.highlight }]} />}
            {text ? (
              <Text style={[styles.letter, { color: c ? (t.dark ? c.text : c.textLight) : t.ink }]}>A</Text>
            ) : (
              !c && <SymbolView name={symbol(['block', 'nosign'])} tintColor={t.mute} size={18} />
            )}
          </Pressable>
        );
      })}
    </View>
  );

  // Pressing the bar must not take the focus (and with it the selected words and the keyboard) from the text;
  // the strip beside the bar catches near misses the same way.
  const keepFocus = { onMouseDown: (e: { preventDefault: () => void }) => e.preventDefault() } as object;

  return (
    <BodyPortal>
      <View
        testID="format-bar"
        accessibilityRole="toolbar"
        accessibilityLabel="Formatting"
        {...keepFocus}
        onLayout={(e) => onHeight?.(e.nativeEvent.layout.height)}
        style={[styles.wrap, { bottom }]}
      >
        <View
          style={[
            styles.bar,
            { backgroundColor: t.dark ? '#2c2c2e' : '#ffffff', borderColor: t.line, marginBottom: panel || bottom ? 8 : Math.max(foot, 8) },
          ]}
        >
          {button({
            label: 'Format',
            on: panel === 'format',
            onPress: opener('format'),
            style: styles.tool,
            children: (ink) => <Text style={[styles.aa, { color: ink }]}>Aa</Text>,
          })}
          {tool(TASK.label, TASK.glyph, () => line('task'), state.lineStyle === 'task')}
          {tool(BULLET.label, BULLET.glyph, () => line('bullet'), state.lineStyle === 'bullet')}
          {tool('Color', ['palette', 'paintpalette'], opener('color'), panel === 'color')}
          {tool('Insert', ['add', 'plus'], opener('insert'), panel === 'insert')}
          {tool('Undo', ['undo', 'arrow.uturn.backward'], () => onPick('undo'))}
          {tool('Hide keyboard', ['keyboard_hide', 'keyboard.chevron.compact.down'], onHide)}
        </View>
        {panel && (
          <View
            testID="format-panel"
            style={[styles.panel, { backgroundColor: sheet, borderColor: t.line, paddingBottom: Math.max(foot, 14) }]}
          >
            <View style={styles.inner}>
              <View style={styles.head}>
                <Text style={[styles.title, { color: t.ink }]}>{TITLES[panel]}</Text>
                {panel === 'color' && state.empty && <Text style={[styles.hint, { color: t.mute }]}>Select words first</Text>}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Close"
                  hitSlop={6}
                  onPress={() => onPanel(null)}
                  style={({ pressed }) => [styles.close, { backgroundColor: cell }, shrink(pressed)]}
                >
                  <SymbolView name={symbol(['close', 'xmark'])} tintColor={t.ink} size={18} />
                </Pressable>
              </View>
              {panel === 'format' && (
                <>
                  <View style={styles.headings}>
                    {HEADINGS.map((h) =>
                      button({
                        label: h.label,
                        on: state.lineStyle === h.style,
                        onPress: () => line(h.style),
                        style: [styles.heading, small && { paddingHorizontal: 5 }],
                        children: (ink) => (
                          <Text
                            numberOfLines={1}
                            style={{ color: ink, fontSize: small ? h.size - 1.5 : h.size, fontWeight: h.style === 'body' ? '400' : '700' }}
                          >
                            {h.label}
                          </Text>
                        ),
                      }),
                    )}
                  </View>
                  <View style={styles.group}>
                    {MARKS.map((m) =>
                      button({
                        label: m.label,
                        on: state.marks.includes(m.mark),
                        onPress: () => onPick({ wrap: m.mark }),
                        style: [styles.cell, { backgroundColor: cell }],
                        children: glyph(m.glyph),
                      }),
                    )}
                    {button({
                      label: 'Clear formatting',
                      off: state.empty,
                      onPress: () => onPick('clear'),
                      style: [styles.cell, { backgroundColor: cell }],
                      children: glyph(['format_clear', 'eraser']),
                    })}
                  </View>
                  <View style={styles.pair}>
                    <View style={[styles.group, { flex: 2 }]}>
                      {LINES.map((l) =>
                        button({
                          label: l.label,
                          on: state.lineStyle === l.style,
                          onPress: () => line(l.style),
                          style: [styles.cell, { backgroundColor: cell }],
                          children: glyph(l.glyph),
                        }),
                      )}
                    </View>
                    <View style={[styles.group, { flex: 1 }]}>
                      {button({
                        label: 'Move out',
                        off: !inList,
                        onPress: () => onPick('outdent'),
                        style: [styles.cell, { backgroundColor: cell }],
                        children: glyph(['format_indent_decrease', 'decrease.indent']),
                      })}
                      {button({
                        label: 'Move in',
                        off: !inList,
                        onPress: () => onPick('indent'),
                        style: [styles.cell, { backgroundColor: cell }],
                        children: glyph(['format_indent_increase', 'increase.indent']),
                      })}
                    </View>
                  </View>
                </>
              )}
              {panel === 'color' && (
                <>
                  <Text style={[styles.label, { color: t.mute }]}>Text</Text>
                  {swatches('text')}
                  <Text style={[styles.label, { color: t.mute }]}>Highlight</Text>
                  {swatches('highlight')}
                </>
              )}
              {panel === 'insert' && (
                <View style={[styles.list, { backgroundColor: cell }]}>
                  {INSERT.map((x, i) => (
                    <Pressable
                      key={x.label}
                      accessibilityRole="button"
                      accessibilityLabel={x.label}
                      onPress={() => onPick(x.cmd)}
                      style={({ pressed }) => [
                        styles.row,
                        i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: t.line },
                        rowPress(pressed, 0),
                      ]}
                    >
                      <SymbolView name={symbol(x.glyph)} tintColor={t.ink} size={20} />
                      <Text style={[styles.rowText, { color: t.ink }]}>{x.label}</Text>
                    </Pressable>
                  ))}
                </View>
              )}
            </View>
          </View>
        )}
      </View>
    </BodyPortal>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'fixed' as 'absolute', left: 0, right: 0, zIndex: 60 },
  bar: {
    flexDirection: 'row',
    alignSelf: 'center',
    width: '95%',
    maxWidth: 460,
    height: 48,
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 4,
    alignItems: 'center',
    shadowColor: '#000000',
    shadowOpacity: 0.18,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 2 },
    elevation: 8,
  },
  tool: { flex: 1, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  aa: { fontSize: 18, fontWeight: '700' },
  panel: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingTop: 12,
  },
  inner: { width: '100%', maxWidth: 520, alignSelf: 'center' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  title: { fontSize: 17, fontWeight: '700' },
  hint: { fontSize: 14 },
  close: { marginLeft: 'auto', width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  headings: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 },
  heading: { height: 44, borderRadius: 13, paddingHorizontal: 9, justifyContent: 'center' },
  group: { flexDirection: 'row', gap: 2, borderRadius: 13, overflow: 'hidden', marginBottom: 12 },
  pair: { flexDirection: 'row', gap: 10 },
  cell: { flex: 1, height: 46, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 14, fontWeight: '600', marginBottom: 6 },
  swatches: { flexDirection: 'row', gap: 4, marginBottom: 14 },
  swatch: { flex: 1, height: 44, borderRadius: 10, borderWidth: 2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  tint: { borderRadius: 8 },
  letter: { fontSize: 19, fontWeight: '700' },
  list: { borderRadius: 16, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, height: 44, paddingHorizontal: 14 },
  rowText: { fontSize: 16.5 },
});
