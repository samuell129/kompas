import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { parseNote } from '@/src/model/note';
import { useConflicts, useNotesService } from '@/src/notes/useNotes';
import { confirmAction } from '@/src/ui/confirm';
import { noteTitle } from '@/src/ui/format';
import { useTheme } from '@/src/ui/useTheme';

// 'name (conflict pc1abc 2026-12-06 1432).md' -> device tag and date from the file name.
function copyLabel(path: string): string {
  const m = /\(conflict (\S+) (\d{4}-\d{2}-\d{2}) (\d{2})(\d{2})\)/.exec(path);
  return m ? `Conflict copy (${m[1]}, ${m[2]} ${m[3]}:${m[4]})` : 'Conflict copy';
}

const excerpt = (body: string) => {
  const s = body.trim().replace(/\s+/g, ' ');
  return s.length > 80 ? `${s.slice(0, 80)}…` : s;
};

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
        contentInsetAdjustmentBehavior="automatic"
        data={items}
        keyExtractor={(i) => i.copy.localId}
        contentContainerStyle={styles.pad}
        ListEmptyComponent={<Text style={{ color: t.muted }}>No conflicts</Text>}
        renderItem={({ item }) => {
          const { copy, original } = item;
          const id = copy.localId;
          const copyBody = parseNote(copy.content).body;
          const currentBody = original ? parseNote(original.content).body : '';
          // Both destructive choices discard one version: confirm and name it.
          const actions: { label: string; destructive: boolean; press: () => void }[] = [
            {
              label: 'Keep conflict copy',
              destructive: true,
              press: () =>
                original
                  ? confirmAction(
                      'Replace current version?',
                      `The current version will be discarded: "${excerpt(currentBody)}"`,
                      'Replace',
                      () => run(() => service.resolveConflictKeepMine(id)),
                    )
                  : run(() => service.resolveConflictKeepMine(id)), // original gone: nothing is discarded
            },
            {
              label: 'Keep current',
              destructive: true,
              press: () =>
                confirmAction(
                  'Delete conflict copy?',
                  `The conflict copy will be discarded: "${excerpt(copyBody)}"`,
                  'Delete copy',
                  () => run(() => service.resolveConflictKeepTheirs(id)),
                ),
            },
            { label: 'Keep both', destructive: false, press: () => run(() => service.resolveConflictKeepBoth(id)) },
          ];
          return (
            <View style={[styles.card, { backgroundColor: t.card, borderColor: t.border }]}>
              <Text style={{ color: t.text, fontWeight: '700', fontSize: 16 }}>{noteTitle(original ?? copy)}</Text>
              <Text style={[styles.label, { color: t.muted }]}>
                {original ? 'Current version' : 'Original is gone'}
              </Text>
              {original && <Text style={{ color: t.text }}>{parseNote(original.content).body}</Text>}
              <Text style={[styles.label, { color: t.muted }]}>{copyLabel(copy.path)}</Text>
              <Text style={{ color: t.text }}>{parseNote(copy.content).body}</Text>
              <View style={styles.actions}>
                {actions.map((a) => (
                  <Pressable
                    key={a.label}
                    accessibilityRole="button"
                    onPress={a.press}
                    style={[
                      styles.btn,
                      a.destructive ? { borderWidth: 1, borderColor: t.danger } : { backgroundColor: t.tint },
                    ]}>
                    <Text style={[styles.btnText, a.destructive && { color: t.danger }]}>{a.label}</Text>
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
