import { useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { PHONE_BAR_ROOM, SIDEBAR_MIN_WIDTH } from '@/src/ui/GlassTabBar';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { HEALTH_SECTIONS } from '@/src/fitness/healthCards';
import { NoteEditor } from '@/src/notes/NoteEditor';
import { useNotes, useNotesService } from '@/src/notes/useNotes';
import { parseNote } from '@/src/model/note';
import { noteTitle, timeAgo } from '@/src/ui/format';
import { useTheme } from '@/src/ui/useTheme';
import { ConflictBanner } from '@/src/ui/ConflictBanner';
import { useRefresh } from '@/src/ui/useRefresh';
import { TabScreen } from '@/src/ui/TabScreen';
import { GlassCard } from '@/src/ui/glass';
import { ListRow, PressScale, TextField } from '@/src/ui/controls';
import { PAGE_MAX } from '@/src/ui/pageWidth';

export default function NotesScreen() {
  const t = useTheme();
  const router = useRouter();
  const service = useNotesService();
  const notes = useNotes('notes');
  // Opened from a collection's section (Health & Fitness): only its notes, and New note is filed there.
  const params = useLocalSearchParams<{ collection?: string; section?: string }>();
  const collection = typeof params.collection === 'string' && params.collection ? params.collection : undefined;
  const section = typeof params.section === 'string' && params.section ? params.section : undefined;
  const sectionName = HEALTH_SECTIONS.find((s) => s.id === section)?.label ?? section;
  const { width } = useWindowDimensions();
  const wide = width >= 768;
  const [filter, setFilter] = useState('');
  const refresh = useRefresh();
  const [selected, setSelected] = useState<string | null>(null);

  const q = filter.trim().toLowerCase();
  const inPlace = (content: string) => {
    if (!collection) return true;
    const extra = parseNote(content).extra;
    return extra.collection === collection && (!section || extra.section === section);
  };
  const shown = notes.filter((r) => inPlace(r.content) && (!q || noteTitle(r).toLowerCase().includes(q)));

  const open = (id: string) => (wide ? setSelected(id) : router.push(`/note/${id}`));
  const add = async () => {
    const rec = await service.createNote(collection ? { collection, ...(section ? { section } : {}) } : {});
    open(rec.localId);
  };

  const list = (
    <View style={[styles.list, wide ? styles.listWide : styles.listNarrow]}>
      <View style={styles.bar}>
        <TextField
          value={filter}
          onChangeText={setFilter}
          placeholder="Filter titles…"
          accessibilityLabel="Filter titles"
          containerStyle={styles.filter}
          style={{ backgroundColor: t.solid ? t.solidCard : t.glass2 }}
        />
        <PressScale
          accessibilityRole="button"
          accessibilityLabel="New note"
          onPress={add}
          style={[styles.plus, { backgroundColor: t.fill }]}
        >
          <Text style={styles.plusText}>+</Text>
        </PressScale>
      </View>
      {collection && (
        <View style={styles.bar}>
          <Text style={[t.type.body, { color: t.onWall, fontWeight: '600', flex: 1 }]}>{sectionName ?? 'Health & Fitness'}</Text>
          <Text
            accessibilityRole="button"
            onPress={() => router.setParams({ collection: '', section: '' })}
            style={[t.type.body, { color: t.link }]}
          >
            All notes
          </Text>
        </View>
      )}
      <ConflictBanner />
      <GlassCard style={styles.card}>
        <FlatList
          refreshControl={<RefreshControl refreshing={refresh.refreshing} onRefresh={refresh.onRefresh} />}
          data={shown}
          keyExtractor={(r) => r.localId}
          ListEmptyComponent={
            <Text style={[styles.empty, { color: t.mute }]}>{q ? 'No titles match.' : 'No notes yet. Tap + to write one.'}</Text>
          }
          renderItem={({ item, index }) => {
            const p = parseNote(item.content);
            return (
              <ListRow
                title={noteTitle(item)}
                subtitle={timeAgo(p.updated ?? p.created)}
                selected={wide && item.localId === selected}
                last={index === shown.length - 1}
                onPress={() => open(item.localId)}
              />
            );
          }}
        />
      </GlassCard>
    </View>
  );

  return (
    <TabScreen title="Notes" back>
      <View style={[styles.screen, width < SIDEBAR_MIN_WIDTH && { paddingBottom: PHONE_BAR_ROOM - 24 }]}>
        {list}
        {wide && (
          <View style={[styles.editor, { backgroundColor: t.solid ? t.solidCard : t.paper, borderColor: t.line }]}>
            {selected ? (
              <NoteEditor localId={selected} onLocalIdChange={setSelected} onDeleted={() => setSelected(null)} />
            ) : (
              <View style={styles.center}>
                <Text style={{ color: t.mute }}>Select a note</Text>
              </View>
            )}
          </View>
        )}
      </View>
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, flexDirection: 'row', gap: 14, paddingHorizontal: 16, paddingBottom: 16, maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center' },
  list: { gap: 12 },
  listNarrow: { flex: 1 },
  // Fixed column: no flex here, or react-native-web sets flex-basis 0 and the column collapses.
  listWide: { width: 340, flexShrink: 0 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  filter: { flex: 1 },
  plus: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  plusText: { color: '#fff', fontSize: 26, lineHeight: 30, fontWeight: '300' },
  card: { flex: 1, paddingVertical: 4 },
  empty: { paddingVertical: 20, textAlign: 'center' },
  editor: { flex: 1, borderRadius: 22, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
