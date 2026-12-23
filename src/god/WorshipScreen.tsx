// Worship (spec 8.14, owner's draft stage6-worship-sbor.png): songs (search ignoring accents,
// favourites, "without key") and setlists, the next one marked. New song and New setlist.
import type { Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AreaHeader } from '../areas/hubTiles';
import { dayKey } from '../days/dates';
import { useRecords } from '../records/useRecords';
import { Card } from '../ui/Card';
import { CardGrid, Span } from '../ui/CardGrid';
import { Chip, TextField } from '../ui/controls';
import { useNow } from '../ui/useNow';
import { useTheme } from '../ui/useTheme';
import { PAGE_MAX } from '@/src/ui/pageWidth';
import { GOD_FOLDERS, nextDated, shortDate, songMatches, toSetlist, toSong } from './godModel';
import { Count, Empty, GodRow, itemHref, NewSheet, Tag, useGodList } from './godUi';
import { PageScroll } from '../ui/PageScroll';

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const PAGE = 40;

export function WorshipScreen({ onOpen }: { onOpen: (href: Href) => void }) {
  const t = useTheme();
  const today = dayKey(useNow(60_000));
  const records = useRecords();
  const songs = useGodList(GOD_FOLDERS.songs, toSong);
  const setlists = useGodList(GOD_FOLDERS.setlists, toSetlist);
  const [query, setQuery] = useState('');
  const [favOnly, setFavOnly] = useState(false);
  const [noKey, setNoKey] = useState(false);
  const [all, setAll] = useState(false);
  const [adding, setAdding] = useState<'song' | 'setlist' | null>(null);

  const shown = songs
    .filter((s) => songMatches(s, query) && (!favOnly || s.favourite) && (!noKey || !s.key))
    .sort((a, b) => Number(b.favourite) - Number(a.favourite) || a.name.localeCompare(b.name, 'cs'));
  const next = nextDated(setlists, today);
  const ordered = [
    ...setlists.filter((s) => s.date && s.date >= today).sort((a, b) => String(a.date).localeCompare(String(b.date))),
    ...setlists.filter((s) => !s.date || s.date < today).sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '')),
  ];

  const create = async (v: Record<string, string>) => {
    const kind = adding;
    setAdding(null);
    const id =
      kind === 'song'
        ? await records.create(GOD_FOLDERS.songs, 'song', v.name, { name: v.name, author: v.author }, '## V1\n\n## REF\n')
        : await records.create(GOD_FOLDERS.setlists, 'setlist', v.name, { name: v.name, date: v.date }, '');
    onOpen(itemHref(id));
  };

  return (
    <PageScroll contentContainerStyle={[styles.content, { gap: t.space.md }]} keyboardShouldPersistTaps="handled">
      <AreaHeader
        picture="WORSHIP.webp"
        title="Worship"
        sub={`${plural(songs.length, 'song')}, ${plural(setlists.length, 'setlist')}`}
        action={{
          label: 'New song',
          onPress: () => setAdding('song'),
          phone: { in: 'new', name: 'Song', icon: ['music_note', 'music.note'] },
        }}
        action2={{
          label: 'New setlist',
          onPress: () => setAdding('setlist'),
          phone: { in: 'new', name: 'Setlist', icon: ['queue_music', 'music.note.list'] },
        }}
      />
      <View style={[styles.tools, { gap: t.space.sm }]}>
        <TextField
          accessibilityLabel="Search songs"
          placeholder="Search songs, authors, themes…"
          value={query}
          onChangeText={setQuery}
          containerStyle={{ flex: 1, minWidth: 220 }}
        />
        <Chip label="★ Favourites" accessibilityLabel="Favourites" selected={favOnly} onPress={() => setFavOnly((x) => !x)} />
        <Chip label="Without key" accessibilityLabel="Without key" selected={noKey} onPress={() => setNoKey((x) => !x)} />
      </View>
      <CardGrid>
        <Span s={7}>
          <Card title="Songs" right={<Count n={shown.length} />} style={{ flex: 1 }}>
            <View testID="songs">
              {(all ? shown : shown.slice(0, PAGE)).map((s) => (
                <GodRow
                  key={s.id}
                  title={s.name}
                  line={[s.order || 'no order yet', s.lang, s.pace].filter(Boolean).join(', ')}
                  left={<Text style={{ color: s.favourite ? '#ffb400' : t.line, fontSize: 16 }}>★</Text>}
                  right={s.key ? <Tag text={s.key} color={t.link} /> : <Tag text="no key" color="#b4630d" bg="rgba(180,99,13,0.14)" />}
                  onPress={() => onOpen(itemHref(s.id))}
                />
              ))}
            </View>
            {!all && shown.length > PAGE && (
              <Pressable accessibilityRole="button" accessibilityLabel={`Show all ${shown.length} songs`} onPress={() => setAll(true)}>
                <Text style={[t.type.small, { color: t.link, fontWeight: '600', marginTop: 6 }]}>{`${shown.length - PAGE} more`}</Text>
              </Pressable>
            )}
            {!shown.length && <Empty text={songs.length ? 'No song matches.' : 'No songs yet. The first one you add shows up here.'} />}
          </Card>
        </Span>
        <Span s={5}>
          <Card title="Setlists" right={<Count n={setlists.length} />} style={{ flex: 1 }}>
            <View testID="setlists">
              {ordered.map((s) => (
                <View key={s.id} style={s === next ? { backgroundColor: t.glass2, borderRadius: 10, paddingHorizontal: 8 } : undefined}>
                  <GodRow
                    title={s.name}
                    line={[plural(s.songs.length, 'song'), s.place, s.band].filter(Boolean).join(', ')}
                    right={
                      <Tag
                        text={s === next ? 'next' : shortDate(s.date) || 'no date'}
                        color={s === next ? t.link : undefined}
                        bg={s === next ? t.solidCard : undefined}
                      />
                    }
                    onPress={() => onOpen(itemHref(s.id))}
                  />
                </View>
              ))}
              {!setlists.length && <Empty text="No setlists yet. New setlist picks songs in order." />}
            </View>
          </Card>
        </Span>
      </CardGrid>
      {adding && (
        <NewSheet
          title={adding === 'song' ? 'New song' : 'New setlist'}
          fields={
            adding === 'song'
              ? [
                  { key: 'name', label: 'Title', required: true },
                  { key: 'author', label: 'Author' },
                ]
              : [
                  { key: 'name', label: 'Name', placeholder: 'Saturday 27 Dec', required: true },
                  { key: 'date', label: 'Date', placeholder: 'YYYY-MM-DD' },
                ]
          }
          onCreate={(v) => void create(v)}
          onClose={() => setAdding(null)}
        />
      )}
    </PageScroll>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 120, maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center' },
  tools: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
});
