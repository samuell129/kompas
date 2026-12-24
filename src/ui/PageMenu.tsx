// The page menu: a ⋮ button in the top right corner of every PC page (owner's reference 2026-12-16:
// icon, label, a tick on the right for an option that is on, light rules between groups). Layout C
// (owner's pick 17 Dec, docs/mockups/page-menu.png): the page's own actions on top under its name
// (src/ui/pageActions.ts), then page (Copy link, Export to PDF, Open in new window), view (Stretch, Text size) and app (Keyboard
// shortcuts, Settings). Copy link, Export to PDF, Open in new window and Text size are web only.
// Export to PDF is the print dialog with "Save as PDF", only on a page that can be printed (paper.ts).
import { router, type Href } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useEffect, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { Pressable } from './Pressable';
import { useTheme } from './appearance';
import { usePageGroup, type PageAction } from './pageActions';
import { usePapers } from './paper';
import { printPaper } from './printPaper';
import { setStretched, useStretched } from './pageWidth';
import { emitShortcut } from './shortcuts';
import { stepTextSize, TEXT_MAX, TEXT_MIN, useTextSize } from './textSize';
import { useGrowFrom } from './motion';
import { rowPress } from './press';

/** Room the page leaves on its right for the ⋮ button (36 wide, 16 from the edge) so it covers no page button. */
/** The ⋯ button's size and its distance from the window's right edge. */
export const MENU_BUTTON = 36;
export const MENU_RIGHT = 12;
/** The strip at the right the page leaves free for the button: the page's thin scroll bar runs right of it, at the window's edge (owner, 23 Dec). */
export const MENU_GUTTER = 52;

const icon = (web: string, ios: string) => ({ ios, android: web, web }) as never;
const web = Platform.OS === 'web';

// Printing leaves out the sidebar, the menu and the PC bar: marked with data-print="hide".
if (web && typeof document !== 'undefined' && !document.getElementById('kompas-print')) {
  const style = document.createElement('style');
  style.id = 'kompas-print';
  style.textContent = '@media print { [data-print="hide"] { display: none !important; } }';
  document.head.appendChild(style);
}

export function PageMenu() {
  const t = useTheme();
  const [open, setOpen] = useState(false);
  const grow = useGrowFrom(open);
  const [choosing, setChoosing] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const stretched = useStretched();
  const size = useTextSize();
  const group = usePageGroup();
  const papers = usePapers();
  const main = papers.filter((p) => !p.label);

  const close = () => {
    setOpen(false);
    setChoosing(null);
    setCopied(false);
  };

  // Escape closes it, as menus do on the PC.
  useEffect(() => {
    if (!open || !web) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const row = (p: {
    label: string;
    glyph?: [string, string];
    onPress?: () => void;
    checked?: boolean;
    danger?: boolean;
    right?: ReactNode;
    indent?: boolean;
    expanded?: boolean;
  }) => (
    <Pressable
      key={p.label}
      accessibilityRole="menuitem"
      accessibilityLabel={p.label}
      accessibilityState={{ checked: p.checked, expanded: p.expanded }}
      onPress={p.onPress}
      style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [
        styles.item,
        p.indent && styles.indent,
        hovered && { backgroundColor: t.glass2 },
        rowPress(pressed, 0),
      ]}
    >
      {p.glyph ? <SymbolView name={icon(...p.glyph)} tintColor={p.danger ? t.danger : t.ink} size={17} /> : <View style={styles.noGlyph} />}
      <Text numberOfLines={1} style={[styles.label, { color: p.danger ? t.danger : t.ink }]}>
        {p.label}
      </Text>
      {p.right}
      {p.checked && <SymbolView name={icon('check', 'checkmark')} tintColor={t.ink} size={17} />}
    </Pressable>
  );

  const hint = (keys: string) => <Text style={[styles.kbd, { color: t.mute, borderColor: t.line }]}>{keys}</Text>;
  const rule = (key: string) => <View key={key} style={[styles.rule, { backgroundColor: t.line }]} />;
  const act = (fn: () => void) => () => {
    close();
    fn();
  };

  const pageRows = (a: PageAction) => {
    if (!a.options)
      return [row({ label: a.label, glyph: a.icon, checked: a.checked, danger: a.danger, onPress: act(() => a.onPress?.()) })];
    const now = a.options.find((o) => o.value === a.value)?.label;
    const isOpen = choosing === a.label;
    return [
      row({
        label: a.label,
        glyph: a.icon,
        expanded: isOpen,
        onPress: () => setChoosing(isOpen ? null : a.label),
        right: (
          <>
            {now && <Text style={[styles.meta, { color: t.mute }]}>{now}</Text>}
            <SymbolView
              name={icon(isOpen ? 'expand_more' : 'chevron_right', isOpen ? 'chevron.down' : 'chevron.right')}
              tintColor={t.mute}
              size={14}
            />
          </>
        ),
      }),
      ...(isOpen
        ? a.options.map((o) =>
            row({ label: o.label, indent: true, checked: o.value === a.value, onPress: act(() => a.onChoose?.(o.value)) }),
          )
        : []),
    ];
  };

  const sizeButton = (label: string, sign: string, dir: 1 | -1, disabled: boolean) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={() => stepTextSize(dir)}
      style={({ hovered }: { hovered?: boolean }) => [
        styles.step,
        hovered && !disabled && { backgroundColor: t.glass2 },
        disabled && { opacity: 0.35 },
      ]}
    >
      <Text style={[styles.stepText, { color: t.ink }]}>{sign}</Text>
    </Pressable>
  );

  return (
    <View style={styles.anchor} pointerEvents="box-none" {...({ dataSet: { print: 'hide' } } as object)}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Page options"
        accessibilityState={{ expanded: open }}
        onPress={() => (open ? close() : setOpen(true))}
        style={({ hovered }: { hovered?: boolean }) => [styles.button, (hovered || open) && { backgroundColor: t.glass2 }]}
      >
        <SymbolView name={icon('more_vert', 'ellipsis')} tintColor={t.onWall} size={20} />
      </Pressable>
      {grow.there && (
        <>
          {/* A click anywhere else closes the menu. */}
          {open && <Pressable accessibilityLabel="Close page options" onPress={close} style={styles.scrim} />}
          <View
            accessibilityRole="menu"
            aria-hidden={grow.leaving || undefined}
            pointerEvents={grow.leaving ? 'none' : 'auto'}
            style={[
              styles.list,
              { backgroundColor: t.menu, borderColor: t.line, shadowColor: t.shadow },
              grow.from(`calc(100% - ${MENU_BUTTON / 2}px)`, '-20px'),
            ]}
          >
            {group && group.actions.length > 0 && (
              <View testID="page-group">
                <Text style={[styles.groupHead, { color: t.mute }]}>{group.title}</Text>
                {group.actions.flatMap(pageRows)}
                {rule('r0')}
              </View>
            )}
            {web && (
              <>
                {row({
                  label: copied ? 'Link copied' : 'Copy link to this page',
                  glyph: copied ? ['check', 'checkmark'] : ['link', 'link'],
                  onPress: () => {
                    void navigator.clipboard?.writeText(window.location.href).catch(() => undefined);
                    setCopied(true);
                    setTimeout(close, 700);
                  },
                })}
                {main.length > 0 &&
                  row({
                    label: 'Export to PDF…',
                    glyph: ['picture_as_pdf', 'doc.richtext'],
                    right: hint('Ctrl+P'),
                    onPress: act(() => printPaper(main)),
                  })}
                {papers.map(
                  (p) => p.label && row({ label: p.label, glyph: ['picture_as_pdf', 'doc.richtext'], onPress: act(() => printPaper([p])) }),
                )}
                {row({
                  label: 'Open in new window',
                  glyph: ['open_in_new', 'macwindow.badge.plus'],
                  onPress: act(() => window.open(window.location.href, '_blank')),
                })}
                {rule('r1')}
              </>
            )}
            {row({
              label: 'Stretch to full width',
              glyph: ['open_in_full', 'arrow.left.and.right'],
              checked: stretched,
              onPress: act(() => setStretched(!stretched)),
            })}
            {web && (
              <View style={[styles.item, styles.sizeRow]}>
                <SymbolView name={icon('format_size', 'textformat.size')} tintColor={t.ink} size={17} />
                <Text style={[styles.label, { color: t.ink }]}>Text size</Text>
                {sizeButton('Smaller text', '−', -1, size <= TEXT_MIN)}
                <Text accessibilityLabel={`Text size ${size} percent`} style={[styles.sizeValue, { color: t.ink }]}>
                  {size}%
                </Text>
                {sizeButton('Larger text', '+', 1, size >= TEXT_MAX)}
              </View>
            )}
            {rule('r2')}
            {row({
              label: 'Keyboard shortcuts',
              glyph: ['keyboard', 'keyboard'],
              right: hint('?'),
              onPress: act(() => emitShortcut('shortcuts')),
            })}
            {row({
              label: 'Settings',
              glyph: ['settings', 'gearshape'],
              right: hint('Ctrl+,'),
              onPress: act(() => router.push('/settings' as Href)),
            })}
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  anchor: { position: 'absolute', top: 12, right: MENU_RIGHT, zIndex: 100, alignItems: 'flex-end' },
  button: { width: MENU_BUTTON, height: MENU_BUTTON, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  // Fixed to the window so a click anywhere closes the menu.
  scrim: { position: 'fixed' as 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: -1, cursor: 'default' as never },
  list: {
    marginTop: 4,
    minWidth: 270,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 5,
    shadowOpacity: 0.18,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  groupHead: { fontSize: 12, fontWeight: '600', paddingHorizontal: 17, paddingTop: 6, paddingBottom: 4 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 34, paddingHorizontal: 12, marginHorizontal: 5, borderRadius: 7 },
  indent: { paddingLeft: 41 },
  noGlyph: { width: 0 },
  label: { flex: 1, fontSize: 14 },
  meta: { fontSize: 13 },
  kbd: { fontSize: 11, borderWidth: StyleSheet.hairlineWidth, borderRadius: 4, paddingHorizontal: 5, paddingVertical: 1 },
  rule: { height: StyleSheet.hairlineWidth, marginVertical: 5, marginHorizontal: 12 },
  sizeRow: { gap: 6 },
  step: { width: 26, height: 26, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  stepText: { fontSize: 16, lineHeight: 18 },
  sizeValue: { fontSize: 13, minWidth: 40, textAlign: 'center', fontVariant: ['tabular-nums'] },
});
