// Worship (spec 8.14; Apple redesign, 24 Dec 2026): the next setlist, the songs with their keys (search ignoring
// accents, favourites, "without key") and the other setlists; on a wide PC window the open one beside them.
import type { Href } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { dayKey } from '../days/dates';
import { useRecords } from '../records/useRecords';
import { Chip } from '../ui/controls';
import { EmptyDetail } from '../ui/EmptyDetail';
import { ListPage } from '../ui/ListPage';
import { NavRow, RowGroup } from '../ui/Rows';
import { TextButton } from '../ui/SectionTitle';
import { useFind } from '../ui/useFind';
import { useNow } from '../ui/useNow';
import { useTheme } from '../ui/useTheme';
import { GodItemScreen, PACES } from './GodItemScreen';
import { GOD_FOLDERS, nextDated, shortDate, songMatches, toSetlist, toSong, type Setlist, type Song } from './godModel';
import { Count, Empty, itemHref, NewSheet, useGodList } from './godUi';

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const PAGE = 40;

export function WorshipScreen({
  onOpen,
  open,
  onClose,
}: {
  onOpen: (href: Href) => void;
  /** The song or setlist beside the list, on a wide PC window. */
  open?: string;
  onClose?: () => void;
}) {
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

  const chip = (label: string, on: boolean, flip: () => void) => (
    <Chip label={label} accessibilityLabel={label} selected={on} onPress={flip} />
  );
  const find = useFind({
    search: { label: 'Search songs', placeholder: 'Search songs, authors, themes…', value: query, onChange: setQuery },
    filters: (
      <>
        {chip('Favourites', favOnly, () => setFavOnly((x) => !x))}
        {chip('Without key', noKey, () => setNoKey((x) => !x))}
      </>
    ),
    chosen: [favOnly && 'fav', noKey && 'key'].filter(Boolean).join(' '),
  });

  const create = async (v: Record<string, string>) => {
    const kind = adding;
    setAdding(null);
    const id =
      kind === 'song'
        ? await records.create(GOD_FOLDERS.songs, 'song', v.name, { name: v.name, author: v.author }, '## V1\n\n## REF\n')
        : await records.create(GOD_FOLDERS.setlists, 'setlist', v.name, { name: v.name, date: v.date }, '');
    onOpen(itemHref(id));
  };

  const songRow = (s: Song) => {
    const tempo = s.tempo ? `${s.tempo} bpm` : PACES.find((p) => p.value === s.pace)?.label;
    return (
      <NavRow
        key={s.id}
        id={s.id}
        title={s.name}
        sub={tempo && tempo[0].toUpperCase() + tempo.slice(1)}
        label={[s.name, s.favourite && 'favourite', s.key ? `key ${s.key}` : 'no key', tempo].filter(Boolean).join(', ')}
        value={
          <View style={styles.end}>
            {s.favourite && <Text style={[styles.star, { color: t.rating }]}>★</Text>}
            <Text style={[styles.key, { color: s.key ? t.link : t.mute }, !s.key && styles.noKey]}>{s.key || 'no key'}</Text>
          </View>
        }
        onPress={() => onOpen(itemHref(s.id))}
      />
    );
  };
  const setRow = (s: Setlist) => (
    <NavRow
      key={s.id}
      id={s.id}
      title={s.name}
      sub={[plural(s.songs.length, 'song'), s.place, s.band].filter(Boolean).join(', ')}
      value={shortDate(s.date) || 'no date'}
      onPress={() => onOpen(itemHref(s.id))}
    />
  );
  const others = ordered.filter((s) => s !== next);
  const list = (
    <>
      {find.bar}
      {next && !query && (
        <RowGroup title="Next setlist" testID="next-setlist">
          {setRow(next)}
        </RowGroup>
      )}
      <RowGroup title="Songs" right={<Count n={shown.length} />} testID="songs">
        {(all ? shown : shown.slice(0, PAGE)).map(songRow)}
        {!all && shown.length > PAGE && (
          <TextButton
            label={`${shown.length - PAGE} more`}
            accessibilityLabel={`Show all ${shown.length} songs`}
            onPress={() => setAll(true)}
          />
        )}
        {!shown.length && <Empty text={songs.length ? 'No song matches.' : 'No songs yet. The first one you add shows up here.'} />}
      </RowGroup>
      {(others.length > 0 || !setlists.length) && !query && (
        <RowGroup title={next ? 'Other setlists' : 'Setlists'} right={<Count n={others.length} />} testID="setlists">
          {others.map(setRow)}
          {!setlists.length && <Empty text="No setlists yet. New setlist picks songs in order." />}
        </RowGroup>
      )}
    </>
  );

  return (
    <ListPage
      home={false}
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
      links={find.links}
      list={list}
      open={open}
      detail={
        open ? (
          <GodItemScreen key={open} id={open} onBack={() => onClose?.()} onOpen={onOpen} />
        ) : (
          <EmptyDetail text="Choose a song or a setlist from the list." />
        )
      }
      sheet={
        adding && (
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
        )
      }
    />
  );
}

const styles = StyleSheet.create({
  end: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  key: { fontSize: 16, fontWeight: '700' },
  noKey: { fontSize: 14, fontWeight: '400' },
  star: { fontSize: 14 },
});
