// The phone's format row (layout A, 17 Dec): a phone has no right-click and iOS's long-press menu
// can't take more items, so the menu's commands sit in a row while a note is edited. ＋ shows a
// second row with the rest (Insert, highlight, code, web link).
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../ui/useTheme';
import type { FormatCmd } from './FormatMenu';
import type { LineStyle } from './mdFormat';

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

type Btn = { label: string; text: string; cmd: FormatCmd; style?: object };

export function FormatRow({ lineStyle, onPick }: { lineStyle: LineStyle; onPick: (cmd: FormatCmd) => void }) {
  const t = useTheme();
  const [more, setMore] = useState(false);
  const main: Btn[] = [
    { label: 'Bold', text: 'B', cmd: { wrap: '**' }, style: { fontWeight: '800' } },
    { label: 'Italic', text: 'I', cmd: { wrap: '*' }, style: { fontStyle: 'italic' } },
    { label: 'Strikethrough', text: 'S', cmd: { wrap: '~~' }, style: { textDecorationLine: 'line-through' } },
    // Heading steps through H1, H2, H3 and back to body text.
    { label: 'Heading', text: 'H', cmd: { line: NEXT_HEADING[lineStyle] } },
    { label: 'Bullet list', text: '•', cmd: { line: 'bullet' } },
    { label: 'Numbered list', text: '1.', cmd: { line: 'number' } },
    { label: 'Task list', text: '☑', cmd: { line: 'task' } },
    { label: 'Quote', text: '❝', cmd: { line: 'quote' } },
    { label: 'Link to a note', text: '[[', cmd: 'noteLink' },
  ];
  const extra: Btn[] = [
    { label: 'Highlight', text: '==', cmd: { wrap: '==' } },
    { label: 'Code', text: '</>', cmd: { wrap: '`' } },
    { label: 'Web link', text: '🔗', cmd: 'webLink' },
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
      <Text style={[styles.text, { color: t.ink }, b.style]}>{b.text}</Text>
    </Pressable>
  );
  return (
    <View style={[styles.wrap, { borderColor: t.line, backgroundColor: t.dark ? '#1c1c1e' : '#f2f2f7' }]}>
      <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {main.map(button)}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="More formatting"
          accessibilityState={{ expanded: more }}
          onPress={() => setMore(!more)}
          style={({ pressed }) => [styles.btn, { backgroundColor: more ? t.fill : t.glass2 }, pressed && { opacity: 0.6 }]}
        >
          <Text style={[styles.text, { color: more ? '#ffffff' : t.ink }]}>＋</Text>
        </Pressable>
      </ScrollView>
      {more && (
        <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
          {extra.map(button)}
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
});
