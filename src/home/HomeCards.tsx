// Home's lines and pictures (spec 8.2; Apple redesign, 24 Dec 2026): Ongoing and Areas as lines with a small picture and
// their count, Collections as pictures. God is a
// collection (owner, 2026-12-14): its tile opens /god (src/god/GodScreen).
// Links into later stages go to /later, which says which stage brings them.
import { addText } from '../ui/addText';
import { useMemo } from 'react';
import type { Href } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../ui/Pressable';
import type { IndexEntry } from '../data/fileIndex';
import { useIndex } from '../data/useIndex';
import { toGoal } from '../goals/goal';
import { areaCounts } from '../areas/areaStats';
import { isConflictCopy, useRecordList } from '../records/useRecords';
import { listGroup, toTask } from '../tasks/task';
import { AREAS, COLLECTIONS } from '../settings/sharedSettings';
import { useTheme } from '../ui/appearance';
import { FoldButton, useFold } from '../ui/Card';
import { GlassCard } from '../ui/glass';
import { shrink } from '../ui/press';
import { NavRow, RowGroup } from '../ui/Rows';
import { SectionTitle } from '../ui/SectionTitle';
import { Pictures, TWO_IN_ROW, type Picture } from '../ui/Pictures';
import { useWindowSize } from '../ui/useWindowSize';
import { useCollectionFacts } from './collectionFacts';

type Open = (href: Href) => void;
const later = (title: string, stage: number): Href => ({ pathname: '/later', params: { title, stage: String(stage) } }) as Href;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const CLOSED = new Set(['done', 'completed', 'cancelled', 'canceled', 'archived']);
const isOpen = (e: IndexEntry) => !CLOSED.has(String(e.fields.status ?? '').toLowerCase());

/** The collections as pictures under a heading, no card around them; they fold on the phone. */
function Shelf({ title, foldKey, items, inRow, size }: { title: string; foldKey: string; items: Picture[]; inRow: number; size: number }) {
  const { foldable, hidden, toggle } = useFold(foldKey);
  return (
    <View style={{ gap: 12 }}>
      <SectionTitle title={title} right={foldable ? <FoldButton title={title} hidden={hidden} onPress={toggle} /> : undefined} />
      {!hidden && <Pictures items={items} inRow={inRow} size={size} />}
    </View>
  );
}

/** What Ongoing counts: open tasks, active and on-hold projects, this year's active goals. */
export function useOngoingCounts(year: number) {
  const open = useIndex((ix) => ix.inFolder('tasks')).filter((e) => isOpen(e) && !isConflictCopy(e));
  const tasks = open.length;
  const now = new Date();
  const overdue = open.filter((e) => listGroup(toTask(e), now) === 'overdue').length; // as the Tasks page counts them
  // Active and on-hold projects are counted apart; done ones not at all.
  const projectEntries = useIndex((ix) => ix.inFolder('projects')).filter((e) => !isConflictCopy(e));
  const projects = projectEntries.filter((e) => (e.fields.status ?? 'active') === 'active').length;
  const onHold = projectEntries.filter((e) => e.fields.status === 'on hold').length;
  // This year's active goals (spec 8.2).
  const goals = useIndex((ix) => ix.inFolder('goals')).filter(
    (e) => !isConflictCopy(e) && (e.fields.status ?? 'active') === 'active' && toGoal(e).year === year,
  ).length;
  return { tasks, overdue, projects, onHold, goals, empty: tasks + projects + onHold + goals === 0 };
}

/** `plain`: the phone, where the two groups of lines need no headings. */
export function OngoingRows({ year, onOpen, plain }: { year: number; onOpen: Open; plain?: boolean }) {
  const { tasks, overdue, projects, onHold, goals } = useOngoingCounts(year);
  const go = (path: string) => () => onOpen(path as Href);
  return (
    <RowGroup title={plain ? undefined : 'Ongoing'}>
      <NavRow
        picture="TO-DO.webp"
        title="Tasks"
        warn={overdue ? `${overdue} overdue` : undefined}
        value={String(tasks)}
        label={`Tasks, ${overdue ? `${overdue} overdue, ` : ''}${tasks} open`}
        onPress={go('/tasks')}
      />
      <NavRow
        picture="PROJECTS.webp"
        title="Projects"
        value={onHold ? `${projects}, ${onHold} on hold` : String(projects)}
        label={`Projects, ${projects} active${onHold ? `, ${onHold} on hold` : ''}`}
        onPress={go('/projects')}
      />
      <NavRow picture="GOALS.webp" title="Goals" value={String(goals)} label={`Goals, ${goals} active in ${year}`} onPress={go('/goals')} />
    </RowGroup>
  );
}

/** A Home card with nothing in it (Phase 5): its name, what is missing, and the action that fills it. */
export function OneLineCard({ title, text, action, onPress }: { title: string; text: string; action: string; onPress: () => void }) {
  const t = useTheme();
  return (
    <GlassCard style={[styles.oneLine, { gap: t.space.sm, paddingVertical: t.space.md }]}>
      <Text style={[t.type.body, { color: t.ink, fontWeight: '600' }]}>{title}</Text>
      <Text style={[t.type.body, { color: t.mute, flex: 1 }]} numberOfLines={1}>
        {text}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={action}
        hitSlop={8}
        onPress={onPress}
        style={({ pressed }) => shrink(pressed)}
      >
        <Text style={[t.type.body, { color: t.link, fontWeight: '600' }]}>{addText(action)}</Text>
      </Pressable>
    </GlassCard>
  );
}

/** Where each area opens: the Personal and Work hubs. */
export const AREA_HREF: Record<string, Href> = { personal: '/personal' as Href, work: '/work' as Href };

/** Open tasks, counted as the area's own page counts them. */
function useAreaLines(): Record<string, string> {
  const taskFiles = useRecordList('tasks');
  return useMemo(() => {
    const tasks = taskFiles.map(toTask);
    const line = (area: string) => {
      const c = areaCounts(area, tasks, [], [], new Date());
      return plural(c.openTasks, 'task');
    };
    return Object.fromEntries(AREAS.map((a) => [a.id, line(a.id)]));
  }, [taskFiles]);
}

export function AreasRows({ onOpen, plain }: { onOpen: Open; plain?: boolean }) {
  const lines = useAreaLines();
  return (
    <RowGroup title={plain ? undefined : 'Areas'}>
      {AREAS.map((a) => (
        <NavRow key={a.id} picture={a.picture} title={a.name} value={lines[a.id]} onPress={() => onOpen(AREA_HREF[a.id])} />
      ))}
    </RowGroup>
  );
}

/** The collections with a page of their own (all of them since Stage 8); any other says it comes later. */
const COLLECTION_PAGE: Record<string, Href> = Object.fromEntries(
  ['god', 'health', 'books', 'food', 'entertainment', 'travel', 'tools', 'interesting', 'money'].map((id) => [id, `/${id}` as Href]),
);
const collectionHref = (c: { id: string; name: string }): Href => COLLECTION_PAGE[c.id] ?? later(c.name, 9);

const collectionPictures = (onOpen: Open): Picture[] =>
  COLLECTIONS.map((c) => ({ picture: c.picture, name: c.name, testID: 'collection-tile', onPress: () => onOpen(collectionHref(c)) }));

/** `wide`: all nine in one row (the PC); four on a phone, two where the text is large. */
export function CollectionsShelf({ wide, onOpen }: { wide: boolean; onOpen: Open }) {
  const { width } = useWindowSize();
  const inRow = wide ? 9 : width >= 600 ? 5 : width < TWO_IN_ROW ? 2 : width < 360 ? 3 : 4;
  return (
    <Shelf
      title="Collections"
      foldKey="home.collections"
      inRow={inRow}
      size={wide ? 80 : width >= 600 ? 76 : 60}
      items={collectionPictures(onOpen)}
    />
  );
}

/** The Collections page: large pictures with a fact under each, five in a row on a PC, three on a phone. */
export function CollectionsGallery({ onOpen }: { onOpen: Open }) {
  const { width } = useWindowSize();
  const facts = useCollectionFacts();
  // The pictures are 256 px: larger than 128 on a PC or 85 on an iPhone they would be soft.
  const size = width >= 1180 ? 128 : width >= 768 ? 108 : width >= 360 ? 84 : 76;
  const items = collectionPictures(onOpen).map((p, i) => ({ ...p, line: facts[COLLECTIONS[i].id] }));
  return (
    <View style={{ marginTop: 12 }}>
      <Pictures items={items} inRow={width < TWO_IN_ROW ? 2 : width >= 900 ? 5 : 3} size={size} gap={width >= 768 ? 36 : 22} />
    </View>
  );
}

const styles = StyleSheet.create({
  oneLine: { flexDirection: 'row', alignItems: 'center' },
});
