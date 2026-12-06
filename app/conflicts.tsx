import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { parseNote } from '@/src/model/note';
import { useConflicts, useNotesService } from '@/src/notes/useNotes';
import { noteTitle } from '@/src/ui/format';
import { useTheme } from '@/src/ui/useTheme';

export default function ConflictsScreen() {
  const t = useTheme();
  const service = useNotesService();
  const items = useConflicts();

  const run = (fn: () => Promise<void>) => {
    fn().catch((e) => console.warn('Resolving conflict failed', e));
  };

  return (
    <View style={[styles.screen, { backgroundColor: t.bg }]}>
      <FlatList
        data={items}
        keyExtractor={(i) => i.copy.localId}
        contentContainerStyle={styles.pad}
        ListEmptyComponent={<Text style={{ color: t.muted }}>No conflicts</Text>}
        renderItem={({ item }) => {
          const { copy, original } = item;
          const id = copy.localId;
          const actions: [string, () => Promise<void>][] = [
            ['Keep mine', () => service.resolveConflictKeepMine(id)],
            ['Keep theirs', () => service.resolveConflictKeepTheirs(id)],
            ['Keep both', () => service.resolveConflictKeepBoth(id)],
          ];
          return (
            <View style={[styles.card, { backgroundColor: t.card, borderColor: t.border }]}>
              <Text style={{ color: t.text, fontWeight: '700', fontSize: 16 }}>{noteTitle(original ?? copy)}</Text>
              <Text style={[styles.label, { color: t.muted }]}>{original ? 'Theirs (current)' : 'Original is gone'}</Text>
              {original && <Text style={{ color: t.text }}>{parseNote(original.content).body}</Text>}
              <Text style={[styles.label, { color: t.muted }]}>Mine (conflict copy)</Text>
              <Text style={{ color: t.text }}>{parseNote(copy.content).body}</Text>
              <View style={styles.actions}>
                {actions.map(([label, fn]) => (
                  <Pressable key={label} accessibilityRole="button" onPress={() => run(fn)} style={[styles.btn, { backgroundColor: t.tint }]}>
                    <Text style={styles.btnText}>{label}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  pad: { padding: 12, gap: 12 },
  card: { padding: 12, borderRadius: 12, borderWidth: 1, gap: 6 },
  label: { fontSize: 12, marginTop: 6 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 8, flexWrap: 'wrap' },
  btn: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 8 },
  btnText: { color: '#fff', fontWeight: '600' },
});
