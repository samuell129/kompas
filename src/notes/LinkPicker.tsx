// The list [[ opens in the editor: notes whose title has the typed words, then "+ New note".
// Arrow keys move the highlight and Enter picks (handled by the editor); a click or tap picks too.
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../ui/useTheme';
import type { IndexedNote } from './noteIndex';
import { fold } from './noteSearch';

const MAX = 6;

/** The notes to offer for `query`, titles starting with it first; never the note being edited. */
export function linkChoices(index: IndexedNote[], query: string, self: string): IndexedNote[] {
  const q = fold(query.trim());
  const others = index.filter((n) => n.localId !== self);
  if (!q) return others.slice(0, MAX);
  const starts = others.filter((n) => fold(n.title).startsWith(q));
  const has = others.filter((n) => !fold(n.title).startsWith(q) && fold(n.title).includes(q));
  return [...starts, ...has].slice(0, MAX);
}

export function LinkPicker({
  choices,
  query,
  highlight,
  onPick,
  onNew,
}: {
  choices: IndexedNote[];
  query: string;
  highlight: number;
  onPick: (n: IndexedNote) => void;
  onNew: (title: string) => void;
}) {
  const t = useTheme();
  const name = query.trim();
  const row =
    (on: boolean) =>
    ({ hovered }: { hovered?: boolean }) => [
      styles.item,
      on ? { backgroundColor: t.fill } : hovered ? { backgroundColor: t.glass2 } : null,
    ];
  return (
    <View
      testID="link-picker"
      accessibilityRole="menu"
      style={[styles.list, { backgroundColor: t.dark ? '#2c2c2e' : '#ffffff', borderColor: t.line, shadowColor: '#000000' }]}
    >
      <Text style={[styles.head, { color: t.mute }]}>LINK TO A NOTE</Text>
      {choices.map((n, i) => (
        <Pressable
          key={n.localId}
          accessibilityRole="button"
          accessibilityLabel={`Link to ${n.title}`}
          onPress={() => onPick(n)}
          style={row(i === highlight)}
        >
          <Text numberOfLines={1} style={[styles.title, { color: i === highlight ? '#ffffff' : t.ink }]}>
            {n.title}
          </Text>
          {!!n.place && <Text style={[styles.place, { color: i === highlight ? 'rgba(255,255,255,0.8)' : t.mute }]}>{n.place}</Text>}
        </Pressable>
      ))}
      {!!name && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`New note "${name}"`}
          onPress={() => onNew(name)}
          style={row(highlight === choices.length)}
        >
          <Text numberOfLines={1} style={[styles.title, { color: highlight === choices.length ? '#ffffff' : t.link }]}>
            {`+ New note "${name}"`}
          </Text>
        </Pressable>
      )}
      {!choices.length && !name && <Text style={[styles.empty, { color: t.mute }]}>Type a note’s name</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    position: 'absolute',
    left: 12,
    bottom: 12,
    width: 300,
    maxWidth: '90%',
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 5,
    shadowOpacity: 0.18,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
    zIndex: 20,
  },
  head: { fontSize: 11, fontWeight: '600', letterSpacing: 0.6, paddingHorizontal: 14, paddingTop: 4, paddingBottom: 3 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 32, paddingHorizontal: 10, marginHorizontal: 5, borderRadius: 7 },
  title: { flex: 1, fontSize: 14 },
  place: { fontSize: 12 },
  empty: { fontSize: 13, paddingHorizontal: 14, paddingVertical: 6 },
});
