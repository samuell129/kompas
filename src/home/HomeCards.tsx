// Home's pictures (spec 8.2, A3 Gallery): Ongoing, Areas and Collections. God is a
// collection (owner, 2026-12-14): its tile opens /god (src/god/GodScreen).
// Links into later stages go to /later, which says which stage brings them.
import { addText } from '../ui/addText';
import { useMemo } from 'react';
import { Image } from 'expo-image';
import type { Href } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../ui/Pressable';
import type { IndexEntry } from '../data/fileIndex';
import { useIndex } from '../data/useIndex';
import { toGoal } from '../goals/goal';
import { areaCounts } from '../areas/areaStats';
import { toProject } from '../projects/project';
import { isConflictCopy, useRecordList } from '../records/useRecords';
import { listGroup, toTask } from '../tasks/task';
import { AREAS, COLLECTIONS, homePicture } from '../settings/sharedSettings';
import { useTheme } from '../ui/appearance';
import { FoldButton, useFold } from '../ui/Card';
import { GlassCard } from '../ui/glass';
import { rowPress, shrink } from '../ui/press';
import { SECTION_HEADING } from '../ui/heading';
import { Pictures, TWO_IN_ROW, type Picture } from '../ui/Pictures';
import { useWindowSize } from '../ui/useWindowSize';

type Open = (href: Href) => void;
const later = (title: string, stage: number): Href => ({ pathname: '/later', params: { title, stage: String(stage) } }) as Href;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const CLOSED = new Set(['done', 'completed', 'cancelled', 'canceled', 'archived']);
const isOpen = (e: IndexEntry) => !CLOSED.has(String(e.fields.status ?? '').toLowerCase());

function Chevron() {
  const t = useTheme();
  return (
    <SymbolView name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' } as never} tintColor={t.mute} size={14} />
  );
}

function Tile({ picture, size = 44, testID }: { picture: string; size?: number; testID?: string }) {
  return (
    <Image
      testID={testID}
      accessibilityLabel=""
      source={homePicture(picture)}
      style={{ width: size, height: size, borderRadius: size * 0.24 }}
      contentFit="cover"
    />
  );
}

/** A row with a picture tile, a title and a line under it, and a chevron. */
function LinkRow({ icon, title, line, onPress }: { icon: React.ReactNode; title: string; line: string; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      style={({ pressed }) => [styles.linkRow, { gap: t.space.md }, rowPress(pressed)]}
    >
      {icon}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[t.type.body, { color: t.ink, fontWeight: '600' }]} numberOfLines={1}>
          {title}
        </Text>
        <Text style={[t.type.small, { color: t.mute }]} numberOfLines={1}>
          {line}
        </Text>
      </View>
      <Chevron />
    </Pressable>
  );
}

/** A heading on the wallpaper with pictures under it, no card around them (A3 Gallery); folds on the phone. */
function Shelf({ title, foldKey, items, inRow }: { title: string; foldKey: string; items: Picture[]; inRow: number }) {
  const t = useTheme();
  const { width } = useWindowSize();
  const { foldable, hidden, toggle } = useFold(foldKey);
  const fit = width < TWO_IN_ROW ? 2 : inRow;
  return (
    <View style={{ gap: t.space.md, marginBottom: 8 }}>
      <View style={[styles.shelfHead, { gap: t.space.sm }]}>
        <Text {...SECTION_HEADING} style={[t.type.section, { color: t.onWall, flex: 1 }]} numberOfLines={1}>
          {title}
        </Text>
        {foldable && <FoldButton title={title} hidden={hidden} onPress={toggle} />}
      </View>
      {!hidden && <Pictures items={items} inRow={fit} size={width < 360 ? 56 : 68} />}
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

export function OngoingShelf({ year, onOpen }: { year: number; onOpen: Open }) {
  const { tasks, overdue, projects, onHold, goals } = useOngoingCounts(year);
  const go = (path: string) => () => onOpen(path as Href);
  return (
    <Shelf
      title="Ongoing"
      foldKey="home.ongoing"
      inRow={3}
      items={[
        {
          picture: 'TO-DO.webp',
          name: 'Tasks',
          line: `${tasks} open`,
          warn: overdue ? `${overdue} overdue` : undefined,
          onPress: go('/tasks'),
        },
        {
          picture: 'PROJECTS.webp',
          name: 'Projects',
          line: onHold ? `${projects} active, ${onHold} on hold` : `${projects} active`,
          onPress: go('/projects'),
        },
        { picture: 'GOALS.webp', name: 'Goals', line: `${goals} active in ${year}`, onPress: go('/goals') },
      ]}
    />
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

/** Open tasks and active projects, counted as the area's own page counts them. */
function useAreaLines(): Record<string, string> {
  const taskFiles = useRecordList('tasks');
  const projectFiles = useRecordList('projects');
  return useMemo(() => {
    const tasks = taskFiles.map(toTask);
    const projects = projectFiles.map(toProject);
    const line = (area: string) => {
      const c = areaCounts(area, tasks, projects, [], new Date());
      return `${plural(c.openTasks, 'open task')}, ${plural(c.projects, 'project')}`;
    };
    return Object.fromEntries(AREAS.map((a) => [a.id, line(a.id)]));
  }, [taskFiles, projectFiles]);
}

export function AreasSection({ wide, onOpen, heading = true }: { wide: boolean; onOpen: Open; heading?: boolean }) {
  const t = useTheme();
  const lines = useAreaLines();
  return (
    <View style={{ gap: t.space.sm }}>
      {heading && (
        <Text {...SECTION_HEADING} style={[t.type.section, { color: t.onWall, marginLeft: 4, marginTop: t.space.sm }]}>
          Areas
        </Text>
      )}
      <View style={[wide && styles.rowWrap, { gap: t.space.md }]}>
        {AREAS.map((a) => (
          <GlassCard key={a.id} style={[wide && { flex: 1 }, { paddingVertical: t.space.md }]}>
            <LinkRow icon={<Tile picture={a.picture} />} title={a.name} line={lines[a.id]} onPress={() => onOpen(AREA_HREF[a.id])} />
          </GlassCard>
        ))}
      </View>
    </View>
  );
}

/** `beside`: it stands next to Ongoing, whose pictures are as wide; alone it keeps the same three in a row. */
export function AreasShelf({ onOpen, beside }: { onOpen: Open; beside: boolean }) {
  const lines = useAreaLines();
  const items = AREAS.map((a) => ({ picture: a.picture, name: a.name, line: lines[a.id], onPress: () => onOpen(AREA_HREF[a.id]) }));
  return <Shelf title="Areas" foldKey="home.areas" inRow={beside ? AREAS.length : 3} items={items} />;
}

/** The collections with a page of their own (all of them since Stage 8); any other says it comes later. */
const COLLECTION_PAGE: Record<string, Href> = Object.fromEntries(
  ['god', 'health', 'books', 'food', 'entertainment', 'travel', 'tools', 'interesting', 'money'].map((id) => [id, `/${id}` as Href]),
);
const collectionHref = (c: { id: string; name: string }): Href => COLLECTION_PAGE[c.id] ?? later(c.name, 9);

const collectionPictures = (onOpen: Open): Picture[] =>
  COLLECTIONS.map((c) => ({ picture: c.picture, name: c.name, testID: 'collection-tile', onPress: () => onOpen(collectionHref(c)) }));

export function CollectionsShelf({ wide, onOpen }: { wide: boolean; onOpen: Open }) {
  return <Shelf title="Collections" foldKey="home.collections" inRow={wide ? 5 : 3} items={collectionPictures(onOpen)} />;
}

/** The Collections page: large pictures, three in a row. */
export function CollectionsGallery({ onOpen }: { onOpen: Open }) {
  const { width } = useWindowSize();
  // The pictures are 256 px: larger than 128 on a PC or 85 on an iPhone they would be soft.
  const size = width >= 1180 ? 128 : width >= 768 ? 108 : width >= 360 ? 84 : 76;
  return (
    <View style={{ marginTop: 12 }}>
      <Pictures items={collectionPictures(onOpen)} inRow={width < TWO_IN_ROW ? 2 : 3} size={size} gap={width >= 768 ? 32 : 22} />
    </View>
  );
}

const styles = StyleSheet.create({
  oneLine: { flexDirection: 'row', alignItems: 'center' },
  linkRow: { flexDirection: 'row', alignItems: 'center', minHeight: 56 },
  rowWrap: { flexDirection: 'row', flexWrap: 'wrap' },
  shelfHead: { flexDirection: 'row', alignItems: 'center', marginHorizontal: 4, marginTop: 8 },
});
