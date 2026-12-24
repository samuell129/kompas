// Entertainment (spec 8.17; Apple redesign, 24 Dec 2026): what to watch, what to listen to, what is seen or heard and the
// best of it, films, series and music alone or together. On a wide PC window the chosen list, or the open item, stands beside.
import { useState } from 'react';
import { useRecords } from '../records/useRecords';
import { Card } from '../ui/Card';
import { Halves, ListPage } from '../ui/ListPage';
import { NavRow, RowGroup } from '../ui/Rows';
import { useSplit } from '../ui/Sheet';
import { useFind } from '../ui/useFind';
import { Count, Empty, FilterChips, NewSheet } from '../god/godUi';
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
import { Bars, CoverTiles, StatTiles, itemHref, newestFirst, useCollection, type CollectionPageProps } from './collectionsUi';
import { ItemScreen } from './ItemScreen';

const FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'film', label: 'Films' },
  { value: 'series', label: 'Series' },
  { value: 'album', label: 'Music' },
] as const;
type Filter = (typeof FILTERS)[number]['value'];
const GENRE_COLORS = ['#5856d6', '#ff9500', '#0066cc', '#34c759', '#ff3b30', '#30b0c7'];

export function EntertainmentScreen({ onOpen, open: openId, onClose }: CollectionPageProps) {
  const split = useSplit();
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

  const lists = {
    watch: {
      title: 'Want to watch',
      items: watch,
      caption: (x: EntItem) =>
        [ENT_LABEL[x.kind], x.year, x.genres[0], x.state === 'watching' ? 'watching' : ''].filter(Boolean).join(', '),
      none: 'Films and series with the status “Want to watch” collect here.',
    },
    listen: {
      title: 'Want to listen',
      items: listen,
      caption: (x: EntItem) => x.artist ?? '',
      none: 'Albums with the status “Want to listen” collect here.',
    },
    done: { title: 'Seen or heard', items: done, caption: entLine, none: 'What you have seen or heard shows up here.' },
    best: {
      title: 'Best rated',
      items: best,
      caption: (x: EntItem) => '★'.repeat(x.rating),
      none: 'Rate a title 4★ or more and it shows here.',
    },
  };
  type ListKey = keyof typeof lists;
  const keys = (Object.keys(lists) as ListKey[]).filter(
    (k) => !(k === 'watch' && filter === 'album') && !(k === 'listen' && filter !== 'all' && filter !== 'album'),
  );
  // Beside the list stands one of these lists, or an item: the address holds either.
  const asked = openId && openId in lists ? (openId as ListKey) : undefined;
  const item = openId && !asked ? openId : undefined;
  const chosen = asked && keys.includes(asked) ? asked : keys[0];
  const covers = (k: ListKey) => (
    <Card key={k} title={lists[k].title} right={<Count n={lists[k].items.length} />} testID={`list-${k}`}>
      <CoverTiles items={lists[k].items.map((x) => tile(x, lists[k].caption(x)))} onOpen={open} />
      {!lists[k].items.length && <Empty text={lists[k].none} />}
    </Card>
  );
  const find = useFind({
    filters: <FilterChips inCard options={FILTERS} value={filter} onChange={setFilter} />,
    chosen: filter === 'all' ? '' : filter,
  });
  const genres = genreCounts(items);

  return (
    <ListPage
      picture="ENTERTAINMENT.webp"
      title="Entertainment"
      sub={`${plural(count('film'), 'film')}, ${plural(count('series'), 'series', 'series')}, ${plural(count('album'), 'album')}`}
      action={{ label: 'New title', onPress: () => setAdding(true), phone: { in: 'new', name: 'Title', icon: ['movie', 'film'] } }}
      links={all.length ? find.links : undefined}
      empty={
        all.length
          ? undefined
          : {
              text: 'Films, series and music you want to see or hear, and what you thought of them.',
              action: { label: 'New title', onPress: () => setAdding(true) },
            }
      }
      open={item ?? chosen}
      detail={item ? <ItemScreen key={item} id={item} onBack={() => onClose?.()} /> : undefined}
      list={
        <>
          {find.bar}
          {split ? (
            <RowGroup>
              {keys.map((k) => (
                <NavRow key={k} id={k} title={lists[k].title} value={String(lists[k].items.length)} onPress={() => onOpen(itemHref(k))} />
              ))}
            </RowGroup>
          ) : (
            keys.map(covers)
          )}
        </>
      }
      overview={
        <>
          {split && covers(chosen)}
          <Halves>
            <Card title="In numbers">
              <StatTiles
                stats={[
                  { n: done.length, label: doneWord },
                  { n: items.length - done.length, label: 'on the list' },
                  { n: average(items.filter((x) => x.rating > 0).map((x) => x.rating)), label: 'average rating' },
                  { n: best.length, label: 'rated 4★ or more' },
                ]}
              />
            </Card>
            <Card title="By genre">
              {genres.length ? (
                <Bars rows={genres.map((g, i) => ({ label: g.genre, n: g.n, color: GENRE_COLORS[i % GENRE_COLORS.length] }))} />
              ) : (
                <Empty text="Fill in the genre and the genres add up here." />
              )}
            </Card>
          </Halves>
        </>
      }
      sheet={
        adding && (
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
        )
      }
    />
  );
}
