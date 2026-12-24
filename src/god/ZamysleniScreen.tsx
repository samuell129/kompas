// Zamyšlení (spec 8.14, owner's draft stage6-god-home.png): today's reflection (the same one all day,
// the next one tomorrow), the library by kind, and Mark read (writes today's date; tap again to undo).
import type { Href } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { Pressable } from '../ui/Pressable';
import { dayKey } from '../days/dates';
import { AreaHeader } from '../areas/hubTiles';
import { useRecords } from '../records/useRecords';
import { Card } from '../ui/Card';
import { CardGrid, Span } from '../ui/CardGrid';
import { useNow } from '../ui/useNow';
import { useTheme } from '../ui/useTheme';
import { PAGE_MAX } from '@/src/ui/pageWidth';
import { firstLine, GOD_FOLDERS, KINDS, readingMinutes, reflectionOfDay, toReflection, type Kind, type Reflection } from './godModel';
import { Count, Empty, FilterChips, GodRow, itemHref, NewSheet, Tag, useGodList } from './godUi';
import { PageScroll } from '../ui/PageScroll';
import { Lines } from '../ui/Rows';
import { saveOrTell } from '../ui/notice';
import { shrink } from '../ui/press';
import { SECTION_HEADING } from '../ui/heading';

const FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'devotional', label: 'Devotionals' },
  { value: 'sermon', label: 'Sermons' },
  { value: 'topic', label: 'Topics' },
  { value: 'unread', label: 'Not read' },
] as const;
type Filter = (typeof FILTERS)[number]['value'];

export const KIND_COLOR: Record<Kind, [string, string]> = {
  devotional: ['#6b44c2', 'rgba(107,68,194,0.14)'],
  sermon: ['#1f7a3a', 'rgba(31,122,58,0.14)'],
  topic: ['#b4630d', 'rgba(180,99,13,0.14)'],
};
export const kindLabel = (k: Kind) => KINDS.find((x) => x.value === k)?.label ?? k;

export function ZamysleniScreen({ onOpen }: { onOpen: (href: Href) => void }) {
  const t = useTheme();
  const today = dayKey(useNow(60_000));
  const records = useRecords();
  const all = useGodList(GOD_FOLDERS.reflections, toReflection).sort((a, b) => a.name.localeCompare(b.name, 'cs'));
  const [filter, setFilter] = useState<Filter>('all');
  const [adding, setAdding] = useState(false);
  const pick = reflectionOfDay(all, today);
  const unread = all.filter((r) => !r.readOn).length;
  const shown = all.filter((r) => filter === 'all' || (filter === 'unread' ? !r.readOn : r.kind === filter));

  const toggleRead = (r: Reflection) =>
    void saveOrTell('Reflection not saved', () => records.update(r.id, (f) => ({ ...f, readOn: r.readOn ? undefined : today })), {
      key: r.id,
    });
  const create = async (v: Record<string, string>) => {
    setAdding(false);
    const id = await records.create(GOD_FOLDERS.reflections, 'reflection', v.name, { name: v.name, ref: v.ref, kind: 'devotional' }, '');
    onOpen(itemHref(id));
  };

  return (
    <PageScroll contentContainerStyle={[styles.content, { gap: t.space.md }]} keyboardShouldPersistTaps="handled">
      <AreaHeader
        picture="ZAMYSLENI.webp"
        title="Reflections"
        sub={`${all.length} ${all.length === 1 ? 'reflection' : 'reflections'}, ${unread} not read`}
        action={{
          label: 'New reflection',
          onPress: () => setAdding(true),
          phone: { in: 'new', name: 'Reflection', icon: ['edit_note', 'square.and.pencil'] },
        }}
      />
      <FilterChips options={FILTERS} value={filter} onChange={setFilter} />
      <CardGrid>
        {pick && filter === 'all' && (
          <Span s={12}>
            <Card title="Today's reflection" right={<Text style={[t.type.small, { color: t.onWall2 }]}>a different one every day</Text>}>
              <Pressable accessibilityRole="link" accessibilityLabel={`Read ${pick.name}`} onPress={() => onOpen(itemHref(pick.id))}>
                <Text {...SECTION_HEADING} style={[t.type.section, { color: t.ink }]}>
                  {pick.name}
                </Text>
                {!!pick.ref && <Text style={[t.type.small, { color: t.mute, fontWeight: '600', marginTop: 2 }]}>{pick.ref}</Text>}
                <Text style={[t.type.body, { color: t.mute, marginTop: t.space.sm }]} numberOfLines={3}>
                  {firstLine(pick.body)}{' '}
                  <Text style={{ color: t.link, fontWeight: '600' }}>{`Read, ${readingMinutes(pick.body)} min`}</Text>
                </Text>
              </Pressable>
            </Card>
          </Span>
        )}
        <Span s={12}>
          <Card title={filter === 'all' ? 'Library' : 'Reflections'} right={<Count n={shown.length} />}>
            <Lines>
              {shown.map((r) => (
                <GodRow
                  key={r.id}
                  title={r.name}
                  line={[r.ref, `${readingMinutes(r.body)} min`].filter(Boolean).join(', ')}
                  left={<Tag text={kindLabel(r.kind)} color={KIND_COLOR[r.kind][0]} bg={KIND_COLOR[r.kind][1]} />}
                  right={
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={r.readOn ? `Mark ${r.name} not read` : `Mark ${r.name} read`}
                      accessibilityState={{ selected: !!r.readOn }}
                      onPress={() => toggleRead(r)}
                      style={({ pressed }) => [
                        styles.read,
                        r.readOn ? { backgroundColor: '#34c759', borderColor: '#34c759' } : { borderColor: t.line },
                        shrink(pressed),
                      ]}
                    >
                      <Text style={[t.type.small, { color: r.readOn ? '#ffffff' : t.ink, fontWeight: '600' }]}>
                        {r.readOn ? 'Read' : 'Mark read'}
                      </Text>
                    </Pressable>
                  }
                  onPress={() => onOpen(itemHref(r.id))}
                />
              ))}
            </Lines>
            {!shown.length && <Empty text={all.length ? 'Nothing here.' : 'No reflections yet. The first one you add shows up here.'} />}
          </Card>
        </Span>
      </CardGrid>
      {adding && (
        <NewSheet
          title="New reflection"
          fields={[
            { key: 'name', label: 'Title', required: true },
            { key: 'ref', label: 'Key verse', placeholder: 'Mark 9:35' },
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
  read: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 5 },
});
