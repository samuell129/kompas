// Home's cards after the calendar (spec 8.2): Habits, Ongoing, Areas and Collections. God is a
// collection (owner, 2026-12-14): its tile opens /god (src/god/GodScreen).
// Links into later stages go to /later, which says which stage brings them.
import { useMemo } from 'react';
import { Image } from 'expo-image';
import type { Href } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../ui/Pressable';
import { dayScore } from '../days/dayFields';
import { dayPath } from '../days/days';
import type { IndexEntry } from '../data/fileIndex';
import { useIndex } from '../data/useIndex';
import { toGoal } from '../goals/goal';
import { areaCounts } from '../areas/areaStats';
import { toProject } from '../projects/project';
import { isConflictCopy, useRecordList } from '../records/useRecords';
import { toTask } from '../tasks/task';
import { AREAS, COLLECTIONS, homePicture } from '../settings/sharedSettings';
import { useSharedSettings } from '../settings/useSharedSettings';
import { useTheme } from '../ui/appearance';
import { Card } from '../ui/Card';
import { GlassCard } from '../ui/glass';
import { HabitRing } from '../ui/HabitRing';
import { HabitRows } from '../ui/HabitRows';
import { rowPress, shrink } from '../ui/press';
import { SECTION_HEADING } from '../ui/heading';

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

export function HabitsHomeCard({ todayKey, fill }: { todayKey: string; fill?: boolean }) {
  const t = useTheme();
  const { habits } = useSharedSettings();
  const fields = useIndex((ix) => ix.byPath(dayPath(todayKey))?.fields ?? null);
  const s = dayScore(fields, habits, todayKey);
  return (
    <Card
      title="Habits"
      foldKey="home.habits"
      style={fill && { flex: 1 }}
      right={<Text style={{ color: t.mute, fontSize: 15 }}>{`${s.done} of ${s.total}`}</Text>}
    >
      <View style={[styles.center, { gap: 4, marginBottom: t.space.md }]}>
        <HabitRing habits={habits} day={todayKey} fields={fields} size={130} stroke={14} label={`${s.done}/${s.total}`} />
        <Text style={[t.type.small, { color: t.mute }]}>habits done</Text>
      </View>
      <HabitRows dateKey={todayKey} home />
    </Card>
  );
}

/** What Ongoing counts: open tasks, active and on-hold projects, this year's active goals. */
export function useOngoingCounts(year: number) {
  const tasks = useIndex((ix) => ix.inFolder('tasks')).filter((e) => isOpen(e) && !isConflictCopy(e)).length;
  // Active and on-hold projects are counted apart; done ones not at all.
  const projectEntries = useIndex((ix) => ix.inFolder('projects')).filter((e) => !isConflictCopy(e));
  const projects = projectEntries.filter((e) => (e.fields.status ?? 'active') === 'active').length;
  const onHold = projectEntries.filter((e) => e.fields.status === 'on hold').length;
  // This year's active goals (spec 8.2).
  const goals = useIndex((ix) => ix.inFolder('goals')).filter(
    (e) => !isConflictCopy(e) && (e.fields.status ?? 'active') === 'active' && toGoal(e).year === year,
  ).length;
  return { tasks, projects, onHold, goals, empty: tasks + projects + onHold + goals === 0 };
}

export function OngoingCard({ year, onOpen, fill }: { year: number; onOpen: Open; fill?: boolean }) {
  const { tasks, projects, onHold, goals } = useOngoingCounts(year);
  return (
    <Card title="Ongoing" foldKey="home.ongoing" style={fill && { flex: 1 }}>
      <LinkRow icon={<Tile picture="TO-DO.webp" />} title="Tasks" line={`${tasks} open`} onPress={() => onOpen('/tasks' as Href)} />
      <LinkRow
        icon={<Tile picture="PROJECTS.webp" />}
        title="Projects"
        line={onHold ? `${projects} active, ${onHold} on hold` : `${projects} active`}
        onPress={() => onOpen('/projects' as Href)}
      />
      <LinkRow
        icon={<Tile picture="GOALS.webp" />}
        title="Goals"
        line={`${goals} active in ${year}`}
        onPress={() => onOpen('/goals' as Href)}
      />
    </Card>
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
        <Text style={[t.type.body, { color: t.link, fontWeight: '600' }]}>{action}</Text>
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

/** Personal and Work as rows in one card, for Home under Ongoing. */
export function AreasCard({ onOpen, fill }: { onOpen: Open; fill?: boolean }) {
  const lines = useAreaLines();
  return (
    <Card title="Areas" foldKey="home.areas" style={fill && { flex: 1 }}>
      {AREAS.map((a) => (
        <LinkRow key={a.id} icon={<Tile picture={a.picture} />} title={a.name} line={lines[a.id]} onPress={() => onOpen(AREA_HREF[a.id])} />
      ))}
    </Card>
  );
}

/** The collections with a page of their own (all of them since Stage 8); any other says it comes later. */
const COLLECTION_PAGE: Record<string, Href> = Object.fromEntries(
  ['god', 'health', 'books', 'food', 'entertainment', 'travel', 'tools', 'interesting', 'money'].map((id) => [id, `/${id}` as Href]),
);
const collectionHref = (c: { id: string; name: string }): Href => COLLECTION_PAGE[c.id] ?? later(c.name, 9);

export function CollectionsCard({ wide, onOpen, title = 'Collections' }: { wide: boolean; onOpen: Open; title?: string }) {
  const t = useTheme();
  return (
    <Card title={title} foldKey="home.collections">
      <View style={[styles.rowWrap, { rowGap: t.space.md }]}>
        {COLLECTIONS.map((c) => (
          <Pressable
            key={c.id}
            testID="collection-tile"
            accessibilityRole="button"
            accessibilityLabel={c.name}
            onPress={() => onOpen(collectionHref(c))}
            style={({ pressed }) => [styles.collection, { width: wide ? `${100 / COLLECTIONS.length}%` : '33.333%' }, shrink(pressed)]}
          >
            <Tile picture={c.picture} size={wide ? 64 : 56} />
            <Text style={[styles.collectionName, { color: t.ink }]} numberOfLines={2}>
              {c.name}
            </Text>
          </Pressable>
        ))}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  oneLine: { flexDirection: 'row', alignItems: 'center' },
  center: { alignItems: 'center' },
  linkRow: { flexDirection: 'row', alignItems: 'center', minHeight: 56 },
  rowWrap: { flexDirection: 'row', flexWrap: 'wrap' },
  collection: { alignItems: 'center', gap: 6, paddingHorizontal: 2 },
  collectionName: { fontSize: 13, fontWeight: '500', textAlign: 'center' },
});
