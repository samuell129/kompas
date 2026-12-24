// Bible verses (spec 8.14, owner's draft stage6-god-home.png): study passages, daily verses (the day
// files' verse and what was read), and verses saved from the God home. New study makes a study.
import type { Href } from 'expo-router';
import { useState } from 'react';
import { StyleSheet } from 'react-native';
import { useIndex } from '../data/useIndex';
import { dayKey } from '../days/dates';
import { howKey } from '../days/dayFields';
import { AreaHeader } from '../areas/hubTiles';
import { useRecords } from '../records/useRecords';
import { Card } from '../ui/Card';
import { CardGrid, Span } from '../ui/CardGrid';
import { useNow } from '../ui/useNow';
import { useTheme } from '../ui/useTheme';
import { PAGE_MAX } from '@/src/ui/pageWidth';
import { BIBLE_HABIT, byDateDesc, firstLine, GOD_FOLDERS, shortDate, splitVerse, toStudy, toVerse } from './godModel';
import { Count, Empty, FilterChips, GodRow, itemHref, NewSheet, Tag, useGodList } from './godUi';
import { PageScroll } from '../ui/PageScroll';
import { Lines } from '../ui/Rows';

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'study', label: 'Study' },
  { value: 'daily', label: 'Daily' },
  { value: 'saved', label: 'Saved' },
] as const;
type Filter = (typeof FILTERS)[number]['value'];

export function BibleScreen({ onOpen }: { onOpen: (href: Href) => void }) {
  const t = useTheme();
  const today = dayKey(useNow(60_000));
  const records = useRecords();
  const studies = useGodList(GOD_FOLDERS.studies, toStudy).sort((a, b) => a.name.localeCompare(b.name, 'cs'));
  const saved = useGodList(GOD_FOLDERS.verses, toVerse).sort(byDateDesc);
  const dayEntries = useIndex((ix) => ix.inFolder('days'));
  const [filter, setFilter] = useState<Filter>('all');
  const [adding, setAdding] = useState(false);
  const show = (k: Filter) => filter === 'all' || filter === k;

  const daily = dayEntries
    .map((e) => ({
      key: e.path.slice(5, 15),
      verse: String(e.fields.verse ?? '').trim(),
      how: String(e.fields[howKey(BIBLE_HABIT)] ?? '').trim(),
    }))
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d.key) && (d.verse || d.how))
    .sort((a, b) => b.key.localeCompare(a.key));

  const create = async (v: Record<string, string>) => {
    setAdding(false);
    const id = await records.create(GOD_FOLDERS.studies, 'study', v.name, { name: v.name, ref: v.ref }, '');
    onOpen(itemHref(id));
  };

  return (
    <PageScroll contentContainerStyle={[styles.content, { gap: t.space.md }]} keyboardShouldPersistTaps="handled">
      <AreaHeader
        picture="BIBLE VERSES.webp"
        title="Bible verses"
        sub={`${plural(studies.length, 'study passage')}, ${saved.length} saved`}
        action={{ label: 'New study', onPress: () => setAdding(true), phone: { in: 'new', name: 'Study', icon: ['menu_book', 'book'] } }}
      />
      <FilterChips options={FILTERS} value={filter} onChange={setFilter} />
      <CardGrid>
        {show('study') && (
          <Span s={12}>
            <Card title="Study passages" right={<Count n={studies.length} />}>
              <Lines>
                {studies.map((s) => (
                  <GodRow
                    key={s.id}
                    title={s.name}
                    line={firstLine(s.body)}
                    right={s.ref ? <Tag text={s.ref} color={t.link} /> : undefined}
                    onPress={() => onOpen(itemHref(s.id))}
                  />
                ))}
              </Lines>
              {!studies.length && <Empty text="No study passages yet. The first one you add shows up here." />}
            </Card>
          </Span>
        )}
        {show('daily') && (
          <Span s={filter === 'all' ? 6 : 12}>
            <Card title="Daily verses" right={<Count n={daily.length} />} style={{ flex: 1 }}>
              <Lines>
                {daily.slice(0, filter === 'all' ? 8 : 60).map((d) => {
                  const v = splitVerse(d.verse);
                  return (
                    <GodRow
                      key={d.key}
                      title={v.ref || v.text || 'Bible reading'}
                      line={d.how ? `Read: ${d.how}` : v.text}
                      right={<Tag text={d.key === today ? 'today' : shortDate(d.key)} />}
                      onPress={() => onOpen(`/day/${d.key}` as Href)}
                    />
                  );
                })}
              </Lines>
              {!daily.length && <Empty text="Daily verses and what you read show up here." />}
            </Card>
          </Span>
        )}
        {show('saved') && (
          <Span s={filter === 'all' ? 6 : 12}>
            <Card title="Saved verses" right={<Count n={saved.length} />} style={{ flex: 1 }}>
              <Lines>
                {saved.map((v) => (
                  <GodRow
                    key={v.id}
                    title={v.ref ?? v.name}
                    line={v.theme}
                    right={v.date ? <Tag text={shortDate(v.date)} /> : undefined}
                    onPress={() => onOpen(itemHref(v.id))}
                  />
                ))}
              </Lines>
              {!saved.length && <Empty text="Verses you save from the God page show up here." />}
            </Card>
          </Span>
        )}
      </CardGrid>
      {adding && (
        <NewSheet
          title="New study passage"
          fields={[
            { key: 'name', label: 'Theme', placeholder: 'Hope', required: true },
            { key: 'ref', label: 'Reference', placeholder: 'Jeremiah 29:10-14' },
          ]}
          onCreate={(v) => void create(v)}
          onClose={() => setAdding(false)}
        />
      )}
    </PageScroll>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 120, maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center' },
});
