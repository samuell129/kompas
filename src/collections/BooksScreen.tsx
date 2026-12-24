// Books (spec 8.17; Apple redesign, 24 Dec 2026): reading now, want to read, finished this year and before, found by
// search and status; beside them the open book, or the year in numbers, a quote and the steps to put into practice.
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../ui/Pressable';
import { dayKey } from '../days/dates';
import { useRecords } from '../records/useRecords';
import { Card } from '../ui/Card';
import { ListPage } from '../ui/ListPage';
import { NavRow, RowGroup } from '../ui/Rows';
import { TextButton } from '../ui/SectionTitle';
import { useFind } from '../ui/useFind';
import { useNow } from '../ui/useNow';
import { useTheme } from '../ui/useTheme';
import { fold } from '../notes/noteSearch';
import { Count, Empty, FilterChips, GodRow, NewSheet } from '../god/godUi';
import {
  COLLECTION_FOLDERS,
  average,
  byName,
  daysBetween,
  shortDate,
  toBook,
  withBookState,
  type Book,
  type BookState,
  practiceOf,
} from './collectionsModel';
import { StatTiles, Thumb, itemHref, newestFirst, useCollection, type CollectionPageProps } from './collectionsUi';
import { ItemScreen, Tick } from './ItemScreen';
import { offerUndo, saveOrTell } from '../ui/notice';

const FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'reading', label: 'Reading' },
  { value: 'want', label: 'Want to read' },
  { value: 'read', label: 'Read' },
] as const;
type Filter = (typeof FILTERS)[number]['value'];

export function BooksScreen({ onOpen, open: openId, onClose }: CollectionPageProps) {
  const t = useTheme();
  const today = dayKey(useNow(60_000));
  const year = today.slice(0, 4);
  const records = useRecords();
  const books = useCollection(COLLECTION_FOLDERS.books, toBook);
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [quoteAt, setQuoteAt] = useState(0);
  const [adding, setAdding] = useState(false);

  const reading = books.filter((b) => b.state === 'reading').sort((a, b) => (b.started ?? '').localeCompare(a.started ?? ''));
  const want = books.filter((b) => b.state === 'want').sort(newestFirst);
  const read = books.filter((b) => b.state === 'read');
  const readThisYear = read.filter((b) => b.finished?.startsWith(year));
  const rated = read.filter((b) => b.rating > 0).map((b) => b.rating);
  const quotes = books.flatMap((b) => b.quotes.map((q) => ({ q, b })));
  const quote = quotes.length ? quotes[quoteAt % quotes.length] : undefined;
  const todos = books.flatMap((b) => b.practice.map((p, i) => ({ b, p, i }))).filter((x) => !x.p.done);
  const open = (b: Book) => onOpen(itemHref(b.id));

  const tick = (b: Book, i: number) => {
    const set = (done: boolean) =>
      saveOrTell(
        'Book not saved',
        () => records.update(b.id, (f) => ({ ...f, practice: practiceOf(f.practice).map((p, j) => (j === i ? { ...p, done } : p)) })),
        { key: b.id },
      );
    void set(true).then((ok) => ok && offerUndo(`Done: ${b.practice[i].text}`, () => void set(false)));
  };

  const create = async (v: Record<string, string>) => {
    setAdding(false);
    const n = Math.max(0, Math.min(60, parseInt(v.chapters, 10) || 0));
    const state = (v.status || 'want') as BookState;
    const fields = withBookState({ name: v.name, author: v.author }, state, today);
    if (n) fields.chapters = Array.from({ length: n }, () => ({}));
    const id = await records.create(COLLECTION_FOLDERS.books, 'book', v.name, fields, '');
    onOpen(itemHref(id));
  };

  const row = (b: Book, extra?: string) => (
    <NavRow
      key={b.id}
      id={b.id}
      title={b.name}
      sub={[b.author, extra].filter(Boolean).join(', ') || undefined}
      left={<Thumb title={b.name} url={b.cover} tall />}
      onPress={() => open(b)}
    />
  );
  const stars = (b: Book) => (b.rating ? `${b.rating} ${b.rating === 1 ? 'star' : 'stars'}` : '');
  const match = (b: Book) => !query.trim() || fold([b.name, b.author].filter(Boolean).join(' ')).includes(fold(query.trim()));
  const hit = { reading: reading.filter(match), want: want.filter(match), read: read.filter(match).sort(byFinish) };
  const inYear = hit.read.filter((b) => b.finished?.startsWith(year));
  const before = hit.read.filter((b) => !b.finished?.startsWith(year));
  const group = (state: BookState, title: string, list: Book[], line: (b: Book) => string, testID: string) =>
    (filter === 'all' || filter === state) &&
    list.length > 0 && (
      <RowGroup title={title} right={<Count n={list.length} />} testID={testID}>
        {list.map((b) => row(b, line(b)))}
      </RowGroup>
    );
  const anyShown = (filter === 'all' ? [...hit.reading, ...hit.want, ...hit.read] : hit[filter]).length > 0;
  const find = useFind({
    search: { label: 'Search books', placeholder: 'Search titles and authors…', value: query, onChange: setQuery },
    filters: <FilterChips inCard options={FILTERS} value={filter} onChange={setFilter} />,
    chosen: filter === 'all' ? '' : filter,
  });

  return (
    <ListPage
      picture="BOOKS.webp"
      title="Books"
      sub={[`${readThisYear.length} read in ${year}`, rated.length ? `${average(rated)} stars on average` : ''].filter(Boolean).join(', ')}
      action={{ label: 'New book', onPress: () => setAdding(true), phone: { in: 'new', name: 'Book', icon: ['menu_book', 'book'] } }}
      links={books.length ? find.links : undefined}
      empty={
        books.length
          ? undefined
          : {
              text: 'Books you are reading, want to read or have read, with your notes and quotes.',
              action: { label: 'Add a book', onPress: () => setAdding(true) },
            }
      }
      open={openId}
      detail={openId ? <ItemScreen key={openId} id={openId} onBack={() => onClose?.()} /> : undefined}
      list={
        <>
          {find.bar}
          {group(
            'reading',
            'Reading now',
            hit.reading,
            (b) => (b.started ? `started ${shortDate(b.started)}, ${Math.max(0, daysBetween(b.started, today))} days` : ''),
            'reading-now',
          )}
          {group('want', 'Want to read', hit.want, () => '', 'want-to-read')}
          {group('read', `Finished in ${year}`, inYear, stars, 'finished')}
          {group('read', 'Read before', before, stars, 'read-before')}
          {!anyShown && <Empty text="No books here." />}
        </>
      }
      overview={
        <>
          <Card title="In numbers">
            <StatTiles
              stats={[
                { n: readThisYear.length, label: 'read this year' },
                { n: average(rated), label: 'average rating' },
                { n: reading.length, label: 'reading' },
                { n: want.length, label: 'want to read' },
              ]}
            />
          </Card>
          {quote && (
            <Card
              title="A quote from your books"
              right={
                quotes.length > 1 && (
                  <TextButton label="Another" accessibilityLabel="Another quote" onPress={() => setQuoteAt((n) => n + 1)} />
                )
              }
            >
              <View style={{ gap: 8 }}>
                <Text style={[styles.quote, { color: t.ink }]}>{`„${quote.q}“`}</Text>
                <Pressable accessibilityRole="link" hitSlop={8} onPress={() => open(quote.b)}>
                  <Text style={[t.type.small, { color: t.link, fontWeight: '600' }]}>
                    {[quote.b.name, quote.b.author].filter(Boolean).join(', ')}
                  </Text>
                </Pressable>
              </View>
            </Card>
          )}
          <RowGroup title="To put into practice" right={<Count n={todos.length} />} testID="practice">
            {todos.map(({ b, p, i }) => (
              <GodRow
                key={`${b.id}-${i}`}
                title={p.text}
                line={b.name}
                left={<Tick on={false} label={p.text} onPress={() => tick(b, i)} />}
                onPress={() => open(b)}
              />
            ))}
            {!todos.length && <Empty text="Open steps under “To put into practice” in your books show up here." />}
          </RowGroup>
        </>
      }
      sheet={
        adding && (
          <NewSheet
            title="New book"
            fields={[
              { key: 'name', label: 'Title', required: true },
              { key: 'author', label: 'Author' },
              { key: 'chapters', label: 'Chapters', placeholder: 'Leave empty to add them later' },
              {
                key: 'status',
                label: 'Status',
                initial: 'want',
                options: [
                  { value: 'want', label: 'Want to read' },
                  { value: 'reading', label: 'Reading now' },
                  { value: 'read', label: 'Read' },
                ],
              },
            ]}
            onCreate={(v) => void create(v)}
            onClose={() => setAdding(false)}
          />
        )
      }
    />
  );
}

const byFinish = (a: Book, b: Book) => (b.finished ?? '').localeCompare(a.finished ?? '') || byName(a, b);

const styles = StyleSheet.create({
  quote: { fontSize: 16, lineHeight: 24, fontStyle: 'italic', borderLeftWidth: 3, borderLeftColor: '#ff9500', paddingLeft: 10 },
});
