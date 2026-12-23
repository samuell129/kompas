import { SymbolView } from 'expo-symbols';
import { useMemo, useState, type ReactNode } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useWindowSize } from '@/src/ui/useWindowSize';
import { SIDEBAR_MIN_WIDTH } from '@/src/ui/GlassTabBar';
import { PHONE_BAR_ROOM, usePhoneLift } from '@/src/ui/phoneRoom';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { HEALTH_SECTIONS } from '@/src/fitness/healthCards';
import { NoteEditor } from '@/src/notes/NoteEditor';
import { useNotes, useNotesService } from '@/src/notes/useNotes';
import { parseNote } from '@/src/model/note';
import { noteTitle, timeAgo } from '@/src/ui/format';
import { useTheme } from '@/src/ui/useTheme';
import { ConflictBanner } from '@/src/ui/ConflictBanner';
import { useRefresh } from '@/src/ui/useRefresh';
import { FilterStrip } from '@/src/ui/FilterStrip';
import { TabScreen } from '@/src/ui/TabScreen';
import { GlassCard } from '@/src/ui/glass';
import { Chip, ListRow, PressScale, TextField } from '@/src/ui/controls';
import { PAGE_MAX } from '@/src/ui/pageWidth';
import { searchParts, tagCounts } from '@/src/notes/noteTags';
import { usePhoneNew, usePhoneTop } from '@/src/ui/phoneTop';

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
  const { width } = useWindowSize();
  const lift = usePhoneLift();
  const wide = width >= 768;
  const [filter, setFilter] = useState('');
  const refresh = useRefresh();
  const [selected, setSelected] = useState<string | null>(null);

  // Tags (owner's pick A, 17 Dec): a row of filters, and #tag in the field; a note needs every tag picked.
  const [picked, setPicked] = useState<string[]>([]);
  const [onlyBookmarked, setOnlyBookmarked] = useState(false);
  const anyBookmarked = notes.some((r) => parseNote(r.content).extra.bookmark === true);
  const allTags = useMemo(() => tagCounts(notes.map((r) => parseNote(r.content).tags)), [notes]);
  const parts = searchParts(filter);
  const q = parts.text.toLowerCase();
  const wanted = [...new Set([...picked, ...parts.tags])];
  const tagged = (content: string) => {
    const p = parseNote(content);
    return wanted.every((x) => p.tags.includes(x)) && (!onlyBookmarked || p.extra.bookmark === true);
  };
  const togglePick = (tag: string) => setPicked((p) => (p.includes(tag) ? p.filter((x) => x !== tag) : [...p, tag]));
  const inPlace = (content: string) => {
    if (!collection) return true;
    const extra = parseNote(content).extra;
    return extra.collection === collection && (!section || extra.section === section);
  };
  const shown = notes.filter((r) => inPlace(r.content) && tagged(r.content) && (!q || noteTitle(r).toLowerCase().includes(q)));

  const open = (id: string) => (wide ? setSelected(id) : router.push(`/note/${id}`));
  const add = async () => {
    const rec = await service.createNote(collection ? { collection, ...(section ? { section } : {}) } : {});
    open(rec.localId);
  };

  const phone = usePhoneTop() !== null;
  usePhoneNew([{ name: 'Note', icon: ['description', 'doc.text'], onPress: () => void add() }]);

  const list = (
    <View style={[styles.list, wide ? styles.listWide : styles.listNarrow]}>
      <View style={styles.bar}>
        <TextField
          value={filter}
          onChangeText={setFilter}
          placeholder="Filter titles or #tags…"
          accessibilityLabel="Filter titles or #tags"
          containerStyle={styles.filter}
          style={{ backgroundColor: t.control }}
        />
        <PressScale
          accessibilityRole="button"
          accessibilityLabel="Inbox"
          onPress={() => router.navigate('/inbox')}
          style={[styles.inbox, { backgroundColor: t.control, borderColor: t.line }]}
        >
          <SymbolView name={{ ios: 'tray', android: 'inbox', web: 'inbox' } as never} tintColor={t.onWall} size={18} />
          <Text style={[t.type.body, { color: t.onWall, fontWeight: '600' }]}>Inbox</Text>
        </PressScale>
        {!phone && (
          <PressScale
            accessibilityRole="button"
            accessibilityLabel="New note"
            onPress={add}
            style={[styles.plus, { backgroundColor: t.fill }]}
          >
            <Text style={styles.plusText}>+</Text>
          </PressScale>
        )}
      </View>
      {collection && (
        <View style={styles.bar}>
          <Text style={[t.type.body, { color: t.onWall, fontWeight: '600', flex: 1 }]}>{sectionName ?? 'Health & Fitness'}</Text>
          <Text
            accessibilityRole="button"
            onPress={() => router.setParams({ collection: '', section: '' })}
            style={[t.type.body, { color: t.onWallLink }]}
          >
            All notes
          </Text>
        </View>
      )}
      {(allTags.length > 0 || anyBookmarked) && (
        <TagFilters strip={!wide} chosen={picked.join()}>
          {anyBookmarked && (
            <Chip
              label="★ Bookmarked"
              accessibilityLabel="Only bookmarked"
              selected={onlyBookmarked}
              onPress={() => setOnlyBookmarked(!onlyBookmarked)}
            />
          )}
          {allTags.map(({ tag }) => (
            <Chip
              key={tag}
              label={`#${tag}`}
              accessibilityLabel={`Only #${tag}`}
              selected={picked.includes(tag)}
              onPress={() => togglePick(tag)}
            />
          ))}
        </TagFilters>
      )}
      <ConflictBanner />
      <GlassCard style={styles.card}>
        <FlatList
          refreshControl={<RefreshControl refreshing={refresh.refreshing} onRefresh={refresh.onRefresh} />}
          data={shown}
          keyExtractor={(r) => r.localId}
          ListEmptyComponent={
            <Text style={[styles.empty, { color: t.mute }]}>
              {q || wanted.length || onlyBookmarked ? 'No notes match.' : 'No notes yet. Tap + to write one.'}
            </Text>
          }
          renderItem={({ item, index }) => {
            const p = parseNote(item.content);
            return (
              <ListRow
                title={noteTitle(item)}
                subtitle={[p.extra.bookmark === true ? '★' : '', timeAgo(p.updated ?? p.created), ...p.tags.map((x) => `#${x}`)]
                  .filter(Boolean)
                  .join(', ')}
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
    <TabScreen title="Notes" picture="JOURNAL.webp" back>
      <View style={[styles.screen, width < SIDEBAR_MIN_WIDTH && { paddingBottom: PHONE_BAR_ROOM - 24 + lift }]}>
        {list}
        {wide && (
          <View style={[styles.editor, { backgroundColor: t.paper, borderColor: t.line }]}>
            {selected ? (
              <NoteEditor localId={selected} onLocalIdChange={setSelected} onDeleted={() => setSelected(null)} onOpenNote={setSelected} />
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

/** On the phone one row that swipes: many tags on several lines left no room for the notes. */
function TagFilters({ strip, chosen, children }: { strip: boolean; chosen: string; children: ReactNode }) {
  return (
    <View testID="tag-filters" style={!strip && styles.tags}>
      {strip ? <FilterStrip chosen={chosen}>{children}</FilterStrip> : children}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    flexDirection: 'row',
    gap: 14,
    paddingHorizontal: 16,
    paddingBottom: 16,
    maxWidth: PAGE_MAX,
    width: '100%',
    alignSelf: 'center',
  },
  list: { gap: 12 },
  listNarrow: { flex: 1 },
  // Fixed column: no flex here, or react-native-web sets flex-basis 0 and the column collapses.
  listWide: { width: 340, flexShrink: 0 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  filter: { flex: 1 },
  inbox: {
    height: 44,
    paddingHorizontal: 14,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  plus: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  plusText: { color: '#fff', fontSize: 26, lineHeight: 30, fontWeight: '300' },
  card: { flex: 1, paddingVertical: 4 },
  empty: { paddingVertical: 20, textAlign: 'center' },
  editor: { flex: 1, borderRadius: 22, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
