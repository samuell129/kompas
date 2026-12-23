// The list of Notes: a page on the phone, the left column on the PC (Apple redesign, 24 Dec 2026). From a section of
// Health & Fitness only its notes, and a new note is filed there.
import { useMemo, useState, type ReactNode } from 'react';
import { RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { HEALTH_SECTIONS } from '../fitness/healthCards';
import { parseNote } from '../model/note';
import { shortDate } from '../collections/collectionsModel';
import { ConflictBanner } from '../ui/ConflictBanner';
import { Chip, ListRow, TextField } from '../ui/controls';
import { FilterStrip } from '../ui/FilterStrip';
import { noteTitle } from '../ui/format';
import { GlassCard } from '../ui/glass';
import { LongList } from '../ui/LongList';
import { PageHeader } from '../ui/PageHeader';
import { PageScroll } from '../ui/PageScroll';
import { usePhoneTop } from '../ui/phoneTop';
import { TextButton } from '../ui/SectionTitle';
import { useSelected } from '../ui/selected';
import { useRefresh } from '../ui/useRefresh';
import { useTheme } from '../ui/useTheme';
import { usePane } from '../ui/useWindowSize';
import { PAGE_MAX } from '../ui/pageWidth';
import { textAfterTitle } from './noteSnippet';
import { searchParts, tagCounts } from './noteTags';
import { useNotes, useNotesService } from './useNotes';

export interface NotePlaceFilter {
  collection?: string;
  section?: string;
}

export function NotesList({ place, onOpen, onAll }: { place?: NotePlaceFilter; onOpen: (localId: string) => void; onAll?: () => void }) {
  const t = useTheme();
  const router = useRouter();
  const service = useNotesService();
  const notes = useNotes('notes');
  const refresh = useRefresh();
  const phone = usePhoneTop() !== null;
  const column = usePane()?.kind === 'list';
  /** The field and the tags stand behind two round buttons. */
  const compact = phone || column;
  const [searching, setSearching] = useState(false);
  const [filtering, setFiltering] = useState(false);
  const [filter, setFilter] = useState('');
  // Tags (owner's pick A, 17 Dec): a row of filters, and #tag in the field; a note needs every tag picked.
  const [picked, setPicked] = useState<string[]>([]);
  const [onlyBookmarked, setOnlyBookmarked] = useState(false);

  const { collection, section } = place ?? {};
  const read = useMemo(() => notes.map((rec) => ({ rec, title: noteTitle(rec), note: parseNote(rec.content) })), [notes]);
  const allTags = useMemo(() => tagCounts(read.map((x) => x.note.tags)), [read]);
  const anyBookmarked = read.some((x) => x.note.extra.bookmark === true);
  const parts = searchParts(filter);
  const q = parts.text.toLowerCase();
  const wanted = [...new Set([...picked, ...parts.tags])];
  const here = read.filter(
    ({ note }) => !collection || (note.extra.collection === collection && (!section || note.extra.section === section)),
  );
  const shown = here.filter(
    ({ note, title }) =>
      wanted.every((x) => note.tags.includes(x)) &&
      (!onlyBookmarked || note.extra.bookmark === true) &&
      (!q || title.toLowerCase().includes(q)),
  );
  const togglePick = (tag: string) => setPicked((p) => (p.includes(tag) ? p.filter((x) => x !== tag) : [...p, tag]));
  const add = async () => {
    const rec = await service.createNote(collection ? { collection, ...(section ? { section } : {}) } : {});
    onOpen(rec.localId);
  };
  // A filter that is on is always seen.
  const tagsShown = (allTags.length > 0 || anyBookmarked) && (!compact || filtering || picked.length > 0 || onlyBookmarked);

  return (
    <PageScroll
      contentContainerStyle={[styles.content, { gap: t.space.md }]}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={refresh.refreshing} onRefresh={refresh.onRefresh} />}
    >
      <PageHeader
        title="Notes"
        facts={here.length ? `${here.length} ${here.length === 1 ? 'note' : 'notes'}` : 'No notes yet'}
        action={{ label: 'New note', onPress: () => void add(), phone: { in: 'new', name: 'Note', icon: ['description', 'doc.text'] } }}
        links={[
          { label: 'Inbox', onPress: () => router.navigate('/inbox'), phone: { in: 'top', icon: ['inbox', 'tray'] } },
          {
            label: 'Search',
            onPress: () => setSearching(!searching),
            phone: { in: 'top', icon: ['search', 'magnifyingglass'] },
            phoneOnly: true,
          },
          ...(allTags.length > 0 || anyBookmarked
            ? [
                {
                  label: 'Filter',
                  onPress: () => setFiltering(!filtering),
                  phone: { in: 'top' as const, icon: ['filter_list', 'line.3.horizontal.decrease'] as [string, string] },
                  phoneOnly: true,
                },
              ]
            : []),
        ]}
      />
      {(!compact || searching || filter !== '') && (
        <TextField
          value={filter}
          onChangeText={setFilter}
          placeholder="Filter titles or #tags…"
          accessibilityLabel="Filter titles or #tags"
          autoFocus={compact}
        />
      )}
      {collection && (
        <View style={styles.bar}>
          <Text style={[t.type.body, { color: t.onWall, fontWeight: '600', flex: 1 }]}>
            {HEALTH_SECTIONS.find((s) => s.id === section)?.label ?? section ?? 'Health & Fitness'}
          </Text>
          {onAll && <TextButton label="All notes" onPress={onAll} />}
        </View>
      )}
      {tagsShown && (
        <TagFilters strip={compact} chosen={picked.join()}>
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
        {shown.length === 0 && (
          <Text style={[styles.empty, { color: t.mute }]}>
            {q || wanted.length || onlyBookmarked ? 'No notes match.' : 'No notes yet. Tap + to write one.'}
          </Text>
        )}
        <LongList
          what="notes"
          items={shown}
          row={({ rec, title, note }, i) => {
            const when = note.updated ?? note.created;
            return (
              <NoteRow
                key={rec.localId}
                id={rec.localId}
                title={title}
                line={[
                  note.extra.bookmark === true ? '★' : '',
                  when ? shortDate(when.slice(0, 10)) : '',
                  textAfterTitle(note.body) || 'No text',
                ]
                  .filter(Boolean)
                  .join(', ')}
                last={i === shown.length - 1}
                onOpen={onOpen}
              />
            );
          }}
        />
      </GlassCard>
    </PageScroll>
  );
}

function NoteRow({
  id,
  title,
  line,
  last,
  onOpen,
}: {
  id: string;
  title: string;
  line: string;
  last: boolean;
  onOpen: (id: string) => void;
}) {
  return <ListRow title={title} subtitle={line} selected={useSelected(id)} last={last} onPress={() => onOpen(id)} />;
}

/** One row that swipes: many tags on several lines left no room for the notes. */
function TagFilters({ strip, chosen, children }: { strip: boolean; chosen: string; children: ReactNode }) {
  return (
    <View testID="tag-filters" style={!strip && styles.tags}>
      {strip ? <FilterStrip chosen={chosen}>{children}</FilterStrip> : children}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center' },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  card: { paddingVertical: 4 },
  empty: { paddingVertical: 20, textAlign: 'center' },
});
