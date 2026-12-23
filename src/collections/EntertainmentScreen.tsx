// Entertainment (spec 8.17, inventory 3, owner's draft stage7-books-food-ent.png): films, series and
// albums. Kind chips filter every card; watchlist, music to listen to, numbers, genres, recently seen
// or heard, best rated.
import type { Href } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { useRecords } from '../records/useRecords';
import { Card } from '../ui/Card';
import { CardGrid, Span } from '../ui/CardGrid';
import { useTheme } from '../ui/useTheme';
import { Count, Empty, FilterChips, GodRow, NewSheet } from '../god/godUi';
import {
  COLLECTION_FOLDERS,
  ENT_LABEL,
  ENT_TYPE,
  average,
  entLine,
  entStatus,
  genreCounts,
  plural,
  toEnt,
  type EntItem,
  type EntKind,
} from './collectionsModel';
import { Bars, CoverTiles, Hub, StatTiles, Stars, itemHref, newestFirst, useCollection } from './collectionsUi';

const FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'film', label: 'Films' },
  { value: 'series', label: 'Series' },
  { value: 'album', label: 'Music' },
] as const;
type Filter = (typeof FILTERS)[number]['value'];
const GENRE_COLORS = ['#5856d6', '#ff9500', '#0066cc', '#34c759', '#ff3b30', '#30b0c7'];

export function EntertainmentScreen({ onOpen }: { onOpen: (href: Href) => void }) {
  const t = useTheme();
  const records = useRecords();
  const all = useCollection(COLLECTION_FOLDERS.entertainment, toEnt);
  const [filter, setFilter] = useState<Filter>('all');
  const [adding, setAdding] = useState(false);
  const items = all.filter((x) => filter === 'all' || x.kind === filter);
  const count = (k: EntKind) => all.filter((x) => x.kind === k).length;
  const watch = items.filter((x) => x.kind !== 'album' && x.state !== 'done').sort(newestFirst);
  const listen = items.filter((x) => x.kind === 'album' && x.state !== 'done').sort(newestFirst);
  const done = items.filter((x) => x.state === 'done').sort(newestFirst);
  const best = items.filter((x) => x.rating >= 4).sort((a, b) => b.rating - a.rating || newestFirst(a, b));
  const doneWord = filter === 'album' ? 'listened' : filter === 'all' ? 'seen or heard' : 'seen';
  const open = (id: string) => onOpen(itemHref(id));
  const tile = (x: EntItem, caption: string) => ({
    id: x.id,
    title: x.name,
    sub: x.kind === 'album' ? x.artist : x.year,
    caption,
    url: x.cover,
  });

  const create = async (v: Record<string, string>) => {
    setAdding(false);
    const kind = (v.type || 'film') as EntKind;
    const id = await records.create(
      COLLECTION_FOLDERS.entertainment,
      'item',
      v.name,
      { name: v.name, kind: ENT_TYPE[kind], artist: kind === 'album' ? v.artist : undefined, status: entStatus(kind, 'want') },
      '',
    );
    onOpen(itemHref(id));
  };

  const watchCard = (
    <Card title="Watchlist" right={<Count n={watch.length} />} style={{ flex: 1 }}>
      <View testID="watchlist">
        <CoverTiles
          items={watch
            .slice(0, 12)
            .map((x) =>
              tile(x, [ENT_LABEL[x.kind], x.year, x.genres[0], x.state === 'watching' ? 'watching' : ''].filter(Boolean).join(', ')),
            )}
          onOpen={open}
        />
        {!watch.length && <Empty text="Films and series with the status “Want to watch” collect here." />}
      </View>
    </Card>
  );
  const musicCard = (
    <Card title="Music to listen to" right={<Count n={listen.length} />} style={{ flex: 1 }}>
      <View testID="music">
        <CoverTiles items={listen.slice(0, 12).map((x) => tile(x, x.artist ?? ''))} onOpen={open} />
        {!listen.length && <Empty text="Albums with the status “Want to listen” collect here." />}
      </View>
    </Card>
  );

  return (
    <Hub
      picture="ENTERTAINMENT.webp"
      title="Entertainment"
      sub={`${plural(count('film'), 'film')}, ${plural(count('series'), 'series', 'series')}, ${plural(count('album'), 'album')}`}
      action={{ label: 'New title', onPress: () => setAdding(true), phone: { in: 'new', name: 'Title', icon: ['movie', 'film'] } }}
    >
      <FilterChips options={FILTERS} value={filter} onChange={setFilter} />
      <CardGrid>
        <Span s={8}>{filter === 'album' ? musicCard : watchCard}</Span>
        <Span s={4}>
          <Card title="In numbers" style={{ flex: 1 }}>
            <StatTiles
              stats={[
                { n: done.length, label: doneWord },
                { n: items.length - done.length, label: 'on the list' },
                { n: average(items.filter((x) => x.rating > 0).map((x) => x.rating)), label: 'average rating' },
                { n: items.filter((x) => x.rating >= 4).length, label: 'rated 4★ or more' },
              ]}
            />
          </Card>
        </Span>
        {filter === 'all' && <Span s={8}>{musicCard}</Span>}
        <Span s={filter === 'all' ? 4 : 6}>
          <Card title="By genre" style={{ flex: 1 }}>
            {genreCounts(items).length ? (
              <Bars rows={genreCounts(items).map((g, i) => ({ label: g.genre, n: g.n, color: GENRE_COLORS[i % GENRE_COLORS.length] }))} />
            ) : (
              <Empty text="Fill in the genre and the genres add up here." />
            )}
          </Card>
        </Span>
        <Span s={6}>
          <Card title="Recently seen or heard" right={<Count n={done.length} />} style={{ flex: 1 }}>
            {done.slice(0, 6).map((x) => (
              <GodRow key={x.id} title={x.name} line={entLine(x)} right={<Stars value={x.rating} />} onPress={() => open(x.id)} />
            ))}
            {!done.length && <Empty text="What you have seen or heard shows up here." />}
          </Card>
        </Span>
        <Span s={filter === 'all' ? 6 : 12}>
          <Card title="Best rated" right={<Count n={best.length} />} style={{ flex: 1 }}>
            <CoverTiles items={best.slice(0, 12).map((x) => tile(x, '★'.repeat(x.rating)))} onOpen={open} />
            {!best.length && <Text style={[t.type.small, { color: t.mute }]}>Items rated 4★ or more show up here.</Text>}
          </Card>
        </Span>
      </CardGrid>
      {adding && (
        <NewSheet
          title="New film, series or album"
          fields={[
            {
              key: 'type',
              label: 'Type',
              initial: 'film',
              options: [
                { value: 'film', label: 'Film' },
                { value: 'series', label: 'Series' },
                { value: 'album', label: 'Music (album)' },
              ],
            },
            { key: 'name', label: 'Title', required: true },
            { key: 'artist', label: 'Artist (albums)' },
          ]}
          onCreate={(v) => void create(v)}
          onClose={() => setAdding(false)}
        />
      )}
    </Hub>
  );
}
