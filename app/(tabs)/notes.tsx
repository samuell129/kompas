import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useRouter } from 'expo-router';
import { NoteEditor } from '@/src/notes/NoteEditor';
import { useNotes, useNotesService } from '@/src/notes/useNotes';
import { noteTitle } from '@/src/ui/format';
import { useTheme } from '@/src/ui/useTheme';
import { ConflictBanner } from '@/src/ui/ConflictBanner';
import { useRefresh } from '@/src/ui/useRefresh';
import { TabScreen } from '@/src/ui/TabScreen';

export default function NotesScreen() {
  const t = useTheme();
  const router = useRouter();
  const service = useNotesService();
  const notes = useNotes('notes');
  const { width } = useWindowDimensions();
  const wide = width >= 768;
  const [filter, setFilter] = useState('');
  const refresh = useRefresh();
  const [selected, setSelected] = useState<string | null>(null);

  const q = filter.trim().toLowerCase();
  const shown = notes.filter((r) => !q || noteTitle(r).toLowerCase().includes(q));

  const open = (id: string) => (wide ? setSelected(id) : router.push(`/note/${id}`));
  const add = async () => {
    const rec = await service.createNote();
    open(rec.localId);
  };

  const list = (
    <View
      style={[styles.list, wide && { width: 320, borderRightWidth: StyleSheet.hairlineWidth, borderColor: t.border }]}>
      <View style={styles.bar}>
        <TextInput
          value={filter}
          onChangeText={setFilter}
          placeholder="Filter titles…"
          placeholderTextColor={t.muted}
          style={[styles.filter, { color: t.text, borderColor: t.border, backgroundColor: t.card }]}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="New note"
          onPress={add}
          style={[styles.plus, { backgroundColor: t.tint }]}>
          <Text style={styles.plusText}>+</Text>
        </Pressable>
      </View>
      <ConflictBanner />
      <FlatList
        refreshing={refresh.refreshing}
        onRefresh={refresh.onRefresh}
        data={shown}
        keyExtractor={(r) => r.localId}
        renderItem={({ item }) => (
          <Pressable
            onPress={() => open(item.localId)}
            style={[
              styles.row,
              { borderColor: t.border },
              wide && item.localId === selected && { backgroundColor: t.card },
            ]}>
            <Text numberOfLines={1} style={{ color: t.text, fontSize: 16 }}>
              {noteTitle(item)}
            </Text>
          </Pressable>
        )}
      />
    </View>
  );

  return (
    <TabScreen title="Notes">
      <View style={styles.screen}>
        {list}
        {wide && (
          <View style={styles.editor}>
            {selected ? (
              <NoteEditor localId={selected} onLocalIdChange={setSelected} onDeleted={() => setSelected(null)} />
            ) : (
              <View style={styles.empty}>
                <Text style={{ color: t.muted }}>Select a note</Text>
              </View>
            )}
          </View>
        )}
      </View>
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, flexDirection: 'row' },
  list: { flex: 1 },
  editor: { flex: 1 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12 },
  filter: { flex: 1, padding: 10, borderWidth: 1, borderRadius: 10, fontSize: 16 },
  plus: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  plusText: { color: '#fff', fontSize: 24, lineHeight: 28 },
  row: { paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
});
