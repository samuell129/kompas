// Under a note: the notes that link to it, each with the line around its link (found automatically).
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../ui/useTheme';
import type { IndexedNote } from './noteIndex';
import { linkedFrom } from './noteLinks';

export function LinkedFrom({ id, index, onOpen }: { id: string | null; index: IndexedNote[]; onOpen: (localId: string) => void }) {
  const t = useTheme();
  const from = linkedFrom(index, id);
  if (!from.length) return null;
  return (
    <View testID="linked-from" style={[styles.wrap, { borderTopColor: t.line }]}>
      <Text style={[styles.head, { color: t.mute }]}>LINKED FROM</Text>
      {from.map((n) => (
        <Pressable
          key={n.localId}
          accessibilityRole="link"
          accessibilityLabel={`Open ${n.title}`}
          onPress={() => onOpen(n.localId)}
          style={({ hovered }: { hovered?: boolean }) => [styles.row, hovered && { backgroundColor: t.glass2 }]}
        >
          <Text numberOfLines={1} style={[styles.title, { color: t.ink }]}>
            {n.title}
          </Text>
          <Text numberOfLines={1} style={[styles.snippet, { color: t.mute }]}>
            {n.snippet}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { borderTopWidth: StyleSheet.hairlineWidth, marginHorizontal: 16, paddingTop: 10, paddingBottom: 12, gap: 2 },
  head: { fontSize: 11, fontWeight: '600', letterSpacing: 0.6, marginBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'baseline', gap: 10, paddingVertical: 4, paddingHorizontal: 4, borderRadius: 6 },
  title: { fontSize: 14, flexShrink: 0, maxWidth: '45%' },
  snippet: { fontSize: 13, flex: 1 },
});
