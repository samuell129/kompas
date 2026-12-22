// The phone's format row (layout A, 17 Dec): a phone has no right-click and iOS's long-press menu
// can't take more items, so the menu's commands sit in a row while a note is edited. ＋ shows a
// second row with the rest (Insert, highlight, code, web link); the palette there shows text and highlight colours.
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../ui/Pressable';
import { useTheme } from '../ui/useTheme';
import type { FormatCmd } from './FormatMenu';
import type { LineStyle } from './mdFormat';
import { COLORS } from './noteColors';
import { SymbolView } from 'expo-symbols';

const NEXT_HEADING: Record<LineStyle, LineStyle> = {
  body: 'h1',
  h1: 'h2',
  h2: 'h3',
  h3: 'body',
  bullet: 'h1',
  number: 'h1',
  task: 'h1',
  quote: 'h1',
};

type Btn = { label: string; text: string; cmd: FormatCmd; style?: object; glyph?: [string, string] };

export function FormatRow({ lineStyle, onPick }: { lineStyle: LineStyle; onPick: (cmd: FormatCmd) => void }) {
  const t = useTheme();
  const [more, setMore] = useState(false);
  const [colors, setColors] = useState(false);
  const main: Btn[] = [
    { label: 'Bold', text: 'B', cmd: { wrap: '**' }, style: { fontWeight: '800' } },
    { label: 'Italic', text: 'I', cmd: { wrap: '*' }, style: { fontStyle: 'italic' } },
    { label: 'Underline', text: 'U', cmd: { wrap: '<u>' }, style: { textDecorationLine: 'underline' } },
    { label: 'Strikethrough', text: 'S', cmd: { wrap: '~~' }, style: { textDecorationLine: 'line-through' } },
    // Heading steps through H1, H2, H3 and back to body text.
    { label: 'Heading', text: 'H', cmd: { line: NEXT_HEADING[lineStyle] } },
    { label: 'Bullet list', text: '•', cmd: { line: 'bullet' } },
    { label: 'Numbered list', text: '1.', cmd: { line: 'number' } },
    { label: 'Task list', text: '', glyph: ['checklist', 'checklist'], cmd: { line: 'task' } },
    { label: 'Quote', text: '❝', cmd: { line: 'quote' } },
    { label: 'Link to a note', text: '[[', cmd: 'noteLink' },
  ];
  const extra: Btn[] = [
    { label: 'Highlight', text: '==', cmd: { wrap: '==' } },
    { label: 'Code', text: '</>', cmd: { wrap: '`' } },
    { label: 'Web link', text: '', glyph: ['link', 'link'], cmd: 'webLink' },
    { label: 'Table', text: 'Table', cmd: { block: 'table' } },
    { label: 'Callout', text: 'Callout', cmd: { block: 'callout' } },
    { label: 'Divider', text: '—', cmd: { block: 'divider' } },
    { label: 'Code block', text: '{ }', cmd: { block: 'code' } },
    { label: 'Today’s date', text: 'Date', cmd: { block: 'date' } },
    { label: 'Clear formatting', text: 'Clear', cmd: 'clear' },
  ];
  const button = (b: Btn) => (
    <Pressable
      key={b.label}
      accessibilityRole="button"
      accessibilityLabel={b.label}
      onPress={() => onPick(b.cmd)}
      style={({ pressed }) => [styles.btn, { backgroundColor: t.glass2 }, pressed && { opacity: 0.6 }]}
    >
      {b.glyph ? (
        <SymbolView name={{ ios: b.glyph[0], android: b.glyph[1], web: b.glyph[1] } as never} tintColor={t.ink} size={18} />
      ) : (
        <Text style={[styles.text, { color: t.ink }, b.style]}>{b.text}</Text>
      )}
    </Pressable>
  );
  return (
    <View style={[styles.wrap, { borderColor: t.line, backgroundColor: t.bar }]}>
      <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {main.map(button)}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="More formatting"
          accessibilityState={{ expanded: more }}
          onPress={() => setMore(!more)}
          style={({ pressed }) => [styles.btn, { backgroundColor: more ? t.fill : t.glass2 }, pressed && { opacity: 0.6 }]}
        >
          <Text style={[styles.text, { color: more ? t.onFill : t.ink }]}>＋</Text>
        </Pressable>
      </ScrollView>
      {more && (
        <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Colors"
            accessibilityState={{ expanded: colors }}
            onPress={() => setColors(!colors)}
            style={({ pressed }) => [styles.btn, { backgroundColor: colors ? t.fill : t.glass2 }, pressed && { opacity: 0.6 }]}
          >
            <SymbolView
              name={{ ios: 'paintpalette', android: 'palette', web: 'palette' } as never}
              tintColor={colors ? t.onFill : t.ink}
              size={18}
            />
          </Pressable>
          {extra.map(button)}
        </ScrollView>
      )}
      {more && colors && (
        <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
          {/* Text colours as coloured letters, then highlights as filled squares. */}
          {[null, ...COLORS].map((c) => (
            <Pressable
              key={`t${c?.name ?? ''}`}
              accessibilityRole="button"
              accessibilityLabel={c ? `Text color ${c.name}` : 'Default text color'}
              onPress={() => onPick({ color: c?.name ?? null, kind: 'text' })}
              style={({ pressed }) => [styles.swatch, { backgroundColor: t.glass2, borderColor: t.line }, pressed && { opacity: 0.6 }]}
            >
              <Text style={[styles.swatchA, { color: c ? (t.dark ? c.text : c.textLight) : t.ink }]}>A</Text>
            </Pressable>
          ))}
          <View style={[styles.gap, { backgroundColor: t.line }]} />
          {[null, ...COLORS].map((c) => (
            <Pressable
              key={`h${c?.name ?? ''}`}
              accessibilityRole="button"
              accessibilityLabel={c ? `Highlight ${c.name}` : 'No highlight'}
              onPress={() => onPick({ color: c?.name ?? null, kind: 'highlight' })}
              style={({ pressed }) => [
                styles.swatch,
                { backgroundColor: c ? c.highlight : 'transparent', borderColor: t.line },
                pressed && { opacity: 0.6 },
              ]}
            >
              {!c && <Text style={[styles.swatchA, { color: t.mute }]}>⌀</Text>}
            </Pressable>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { borderTopWidth: StyleSheet.hairlineWidth },
  row: { gap: 6, paddingHorizontal: 8, paddingVertical: 6 },
  btn: { minWidth: 36, height: 34, borderRadius: 8, paddingHorizontal: 9, alignItems: 'center', justifyContent: 'center' },
  text: { fontSize: 15 },
  swatch: { width: 34, height: 34, borderRadius: 8, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  swatchA: { fontSize: 16, fontWeight: '700' },
  gap: { width: StyleSheet.hairlineWidth, marginHorizontal: 4 },
});
