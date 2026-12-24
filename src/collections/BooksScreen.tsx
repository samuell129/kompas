// Books (spec 8.17, inventory 5, owner's draft stage7-books-food-ent.png): reading now, this year's
// numbers, want to read, the to-dos to put into practice from every book, recently finished, a quote,
// and all books by status. New book makes empty chapters to fill in.
import type { Href } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../ui/Pressable';
import { dayKey } from '../days/dates';
import { useRecords } from '../records/useRecords';
import { Card } from '../ui/Card';
import { CardGrid, Span } from '../ui/CardGrid';
import { useNow } from '../ui/useNow';
import { useTheme } from '../ui/useTheme';
import { usePageActions } from '../ui/pageActions';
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
import { Cover, CoverTiles, Hub, StatTiles, Stars, itemHref, newestFirst, useCollection } from './collectionsUi';
import { Tick } from './ItemScreen';
import { offerUndo, saveOrTell } from '../ui/notice';

const STATE_WORD: Record<BookState, string> = { want: 'want to read', reading: 'reading', read: 'read' };
const FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'reading', label: 'Reading' },
  { value: 'want', label: 'Want to read' },
  { value: 'read', label: 'Read' },
] as const;
type Filter = (typeof FILTERS)[number]['value'];

export function BooksScreen({ onOpen }: { onOpen: (href: Href) => void }) {
  const t = useTheme();
  const today = dayKey(useNow(60_000));
  const year = today.slice(0, 4);
  const records = useRecords();
  const books = useCollection(COLLECTION_FOLDERS.books, toBook);
  const [filter, setFilter] = useState<Filter>('all');
  const [quoteAt, setQuoteAt] = useState(0);
  const [adding, setAdding] = useState(false);

  const reading = books.filter((b) => b.state === 'reading').sort((a, b) => (b.started ?? '').localeCompare(a.started ?? ''));
  const want = books.filter((b) => b.state === 'want').sort(newestFirst);
  const read = books.filter((b) => b.state === 'read');
  const readThisYear = read.filter((b) => b.finished?.startsWith(year));
  const rated = read.filter((b) => b.rating > 0).map((b) => b.rating);
  const finished = read.filter((b) => b.finished).sort((a, b) => (b.finished ?? '').localeCompare(a.finished ?? ''));
  const quotes = books.flatMap((b) => b.quotes.map((q) => ({ q, b })));
  const quote = quotes.length ? quotes[quoteAt % quotes.length] : undefined;
  const todos = books.flatMap((b) => b.practice.map((p, i) => ({ b, p, i }))).filter((x) => !x.p.done);
  const shown = books.filter((b) => filter === 'all' || b.state === filter).sort(byName);
  const open = (b: Book) => onOpen(itemHref(b.id));

  // The page menu (⋮, layout C): the same filter as All books, and New book.
  usePageActions('Books', [
    {
      label: 'Show',
      icon: ['filter_list', 'line.3.horizontal.decrease'],
      options: FILTERS,
      value: filter,
      onChoose: (v) => setFilter(v as Filter),
    },
    { label: 'New book…', icon: ['add', 'plus'], onPress: () => setAdding(true) },
  ]);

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

  return (
    <Hub
      picture="BOOKS.webp"
      title="Books"
      sub={`${reading.length} reading, ${readThisYear.length} read in ${year}, ${want.length} on the list`}
      action={{ label: 'New book', onPress: () => setAdding(true), phone: { in: 'new', name: 'Book', icon: ['menu_book', 'book'] } }}
    >
      <CardGrid>
        <Span s={8}>
          <Card title="Reading now" right={<Count n={reading.length} />} style={{ flex: 1 }}>
            <View testID="reading-now" style={{ gap: t.space.sm }}>
              {reading.slice(0, 4).map((b) => (
                <Pressable key={b.id} accessibilityRole="link" accessibilityLabel={b.name} onPress={() => open(b)} style={styles.reading}>
                  <View style={{ width: 64 }}>
                    <Cover title={b.name} url={b.cover} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[t.type.body, { color: t.ink, fontWeight: '600' }]}>{b.name}</Text>
                    {!!(b.author || b.year) && (
                      <Text style={[t.type.small, { color: t.mute }]}>{[b.author, b.year].filter(Boolean).join(', ')}</Text>
                    )}
                    {!!b.started && (
                      <Text
                        style={[t.type.small, { color: t.mute }]}
                      >{`Started ${shortDate(b.started)}, ${Math.max(0, daysBetween(b.started, today))} days`}</Text>
                    )}
                  </View>
                </Pressable>
              ))}
              {!reading.length && <Empty text="Nothing on the go. Set a book to Reading now and it shows up here." />}
            </View>
          </Card>
        </Span>
        <Span s={4}>
          <Card title={`Books in ${year}`} style={{ flex: 1 }}>
            {/* Phase 5: counts only once there is a book. */}
            {books.length ? (
              <StatTiles
                stats={[
                  { n: readThisYear.length, label: 'read this year' },
                  { n: average(rated), label: 'average rating' },
                  { n: reading.length, label: 'reading' },
                  { n: want.length, label: 'want to read' },
                ]}
              />
            ) : (
              <Empty text="Counts show here once you add a book." />
            )}
          </Card>
        </Span>
        <Span s={8}>
          <Card title="Want to read" right={<Count n={want.length} />} style={{ flex: 1 }}>
            <View testID="want-to-read">
              <CoverTiles
                items={want.slice(0, 12).map((b) => ({ id: b.id, title: b.name, caption: b.author, url: b.cover }))}
                onOpen={(id) => onOpen(itemHref(id))}
              />
              {!want.length && <Empty text="Books you mark Want to read collect here." />}
            </View>
          </Card>
        </Span>
        <Span s={4}>
          <Card
            title="To put into practice"
            right={todos.length ? <Text style={[t.type.small, { color: t.onWall2 }]}>{`${todos.length} open`}</Text> : undefined}
            style={{ flex: 1 }}
          >
            <View testID="practice">
              {todos.slice(0, 8).map(({ b, p, i }) => (
                <GodRow
                  key={`${b.id}-${i}`}
                  title={p.text}
                  line={b.name}
                  left={<Tick on={false} label={p.text} onPress={() => tick(b, i)} />}
                  onPress={() => open(b)}
                />
              ))}
              {!todos.length && <Empty text="Open to-dos under “To put into practice” in your books show up here." />}
            </View>
          </Card>
        </Span>
        <Span s={6}>
          <Card title="Recently finished" right={<Count n={finished.length} />} style={{ flex: 1 }}>
            {finished.slice(0, 6).map((b) => (
              <GodRow
                key={b.id}
                title={b.name}
                line={b.author}
                right={
                  <View style={styles.right}>
                    <Stars value={b.rating} />
                    <Text style={[t.type.small, { color: t.mute }]}>{shortDate(b.finished)}</Text>
                  </View>
                }
                onPress={() => open(b)}
              />
            ))}
            {!finished.length && <Empty text="Books you finish show up here." />}
          </Card>
        </Span>
        <Span s={6}>
          <Card
            title="A quote from your books"
            right={
              quotes.length > 1 ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Another quote"
                  hitSlop={8}
                  onPress={() => setQuoteAt((n) => n + 1)}
                >
                  <Text style={[t.type.small, { color: t.onWallLink, fontWeight: '600' }]}>Another</Text>
                </Pressable>
              ) : undefined
            }
            style={{ flex: 1 }}
          >
            {quote ? (
              <View style={{ gap: 8 }}>
                <Text style={[t.type.body, styles.quote, { color: t.ink }]}>{`„${quote.q}“`}</Text>
                <Pressable accessibilityRole="link" onPress={() => open(quote.b)}>
                  <Text style={[t.type.small, { color: t.link, fontWeight: '600' }]}>
                    {[quote.b.name, quote.b.author].filter(Boolean).join(', ')}
                  </Text>
                </Pressable>
              </View>
            ) : (
              <Empty text="Quotes you add to your books show up here." />
            )}
          </Card>
        </Span>
        <Span s={12}>
          <Card title="All books" right={<Count n={shown.length} />}>
            <FilterChips inCard options={FILTERS} value={filter} onChange={setFilter} />
            <View testID="all-books">
              {shown.map((b) => (
                <GodRow
                  key={b.id}
                  title={b.name}
                  line={[b.author, b.year].filter(Boolean).join(', ')}
                  right={
                    <View style={styles.right}>
                      <Stars value={b.rating} />
                      <Text style={[t.type.small, { color: t.mute }]}>{STATE_WORD[b.state]}</Text>
                    </View>
                  }
                  onPress={() => open(b)}
                />
              ))}
              {!shown.length && (
                <Empty
                  text={books.length ? 'No books here.' : 'No books yet.'}
                  action={books.length ? undefined : { label: 'Add a book', onPress: () => setAdding(true) }}
                />
              )}
            </View>
          </Card>
        </Span>
      </CardGrid>
      {adding && (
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
      )}
    </Hub>
  );
}

const styles = StyleSheet.create({
  reading: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  right: { alignItems: 'flex-end', gap: 2 },
  quote: { fontStyle: 'italic', borderLeftWidth: 3, borderLeftColor: '#ff9500', paddingLeft: 10 },
});
