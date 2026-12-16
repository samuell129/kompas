// Home's cards after the calendar (spec 8.2): Habits, Ongoing, Areas and Collections. God is a
// collection (owner, 2026-12-14): its tile opens /god, which shows GodCard.
// Links into later stages go to /later, which says which stage brings them.
import { useVerseOfTheDay } from '../calendar/useVerse';
import { Image } from 'expo-image';
import type { Href } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { dayScore } from '../days/dayFields';
import { dayPath } from '../days/days';
import type { IndexEntry } from '../data/fileIndex';
import { useIndex } from '../data/useIndex';
import { toGoal } from '../goals/goal';
import { isConflictCopy } from '../records/useRecords';
import { AREAS, COLLECTIONS, homePicture } from '../settings/sharedSettings';
import { useSharedSettings } from '../settings/useSharedSettings';
import { TitleRow } from '../ui/TitleRow';
import { useTheme } from '../ui/appearance';
import { Card } from '../ui/Card';
import { GlassCard, Surface } from '../ui/glass';
import { HabitRing } from '../ui/HabitRing';
import { HabitRows } from '../ui/HabitRows';

type Open = (href: Href) => void;
const later = (title: string, stage: number): Href => ({ pathname: '/later', params: { title, stage: String(stage) } }) as Href;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const CLOSED = new Set(['done', 'completed', 'cancelled', 'canceled', 'archived']);
const isOpen = (e: IndexEntry) => !CLOSED.has(String(e.fields.status ?? '').toLowerCase());
const inArea = (e: IndexEntry, area: string) => String(e.fields.area ?? '').toLowerCase() === area;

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
      source={homePicture(picture)}
      style={{ width: size, height: size, borderRadius: size * 0.24 }}
      contentFit="cover"
    />
  );
}

/** The God page's head (owner, 2026-12-16): the yellow crown beside the title, as the other hubs. */
export function GodHeader() {
  const t = useTheme();
  return (
    <TitleRow>
      <View style={[styles.godHead, { gap: t.space.md }]}>
        <Image testID="god-crown" source={homePicture('GOD.webp')} style={{ width: 60, height: 60, borderRadius: 15 }} contentFit="cover" />
        <Text accessibilityRole="header" style={[t.type.largeTitle, { color: t.onWall, flexShrink: 1 }]}>
          God
        </Text>
      </View>
    </TitleRow>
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
      style={({ pressed }) => [styles.linkRow, { gap: t.space.md }, pressed && { opacity: 0.6 }]}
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
  const s = dayScore(fields, habits);
  return (
    <Card
      title="Habits"
      foldKey="home.habits"
      style={fill && { flex: 1 }}
      right={<Text style={{ color: t.mute, fontSize: 15 }}>{`${s.done} of ${s.total}`}</Text>}
    >
      <View style={[styles.center, { gap: 4, marginBottom: t.space.md }]}>
        <HabitRing habits={habits} fields={fields} size={130} stroke={14} label={`${s.done}/${s.total}`} />
        <Text style={[t.type.small, { color: t.mute }]}>habits done</Text>
      </View>
      <HabitRows dateKey={todayKey} home />
    </Card>
  );
}

export function OngoingCard({ year, onOpen }: { year: number; onOpen: Open }) {
  const tasks = useIndex((ix) => ix.inFolder('tasks')).filter((e) => isOpen(e) && !isConflictCopy(e)).length;
  // Active and on-hold projects are counted apart; done ones not at all.
  const projectEntries = useIndex((ix) => ix.inFolder('projects')).filter((e) => !isConflictCopy(e));
  const projects = projectEntries.filter((e) => (e.fields.status ?? 'active') === 'active').length;
  const onHold = projectEntries.filter((e) => e.fields.status === 'on hold').length;
  // This year's active goals (spec 8.2).
  const goals = useIndex((ix) => ix.inFolder('goals')).filter(
    (e) => !isConflictCopy(e) && (e.fields.status ?? 'active') === 'active' && toGoal(e).year === year,
  ).length;
  return (
    <Card title="Ongoing" foldKey="home.ongoing">
      <LinkRow icon={<Tile picture="TO-DO.webp" />} title="Tasks" line={`${tasks} open`} onPress={() => onOpen('/tasks' as Href)} />
      <LinkRow
        icon={<Tile picture="PROJECTS.webp" />}
        title="Projects"
        line={onHold ? `${projects} active · ${onHold} on hold` : `${projects} active`}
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

const GOD_TILES = [
  { name: 'Bible verses', picture: 'BIBLE VERSES.webp' },
  { name: 'Sbor', picture: 'SBOR.webp' },
  { name: 'Worship', picture: 'WORSHIP.webp' },
  { name: 'Zamyšlení', picture: 'ZAMYSLENI.webp' },
];

export function GodCard({ todayKey, wide, onOpen }: { todayKey: string; wide: boolean; onOpen: Open }) {
  const t = useTheme();
  useVerseOfTheDay(todayKey, true);
  const verse = useIndex((ix) => ix.byPath(dayPath(todayKey))?.fields.verse);
  const text = typeof verse === 'string' ? verse.trim() : '';
  return (
    <Card title="Sections" foldKey="home.god">
      <View style={[styles.godGrid, { gap: t.space.sm }]}>
        {GOD_TILES.map((g) => (
          <Pressable
            key={g.name}
            accessibilityRole="button"
            accessibilityLabel={g.name}
            onPress={() => onOpen(later(g.name, 6))}
            style={({ pressed }) => [{ width: wide ? '48%' : '100%' }, pressed && { opacity: 0.6 }]}
          >
            <Surface style={[styles.godTile, { gap: t.space.sm }]}>
              <Tile testID="god-section-icon" picture={g.picture} size={56} />
              <Text style={[t.type.body, { color: t.ink, fontWeight: '600' }]}>{g.name}</Text>
            </Surface>
          </Pressable>
        ))}
      </View>
      <View style={[styles.divider, { backgroundColor: t.line, marginVertical: t.space.md }]} />
      <Text style={[t.type.small, { color: t.mute, marginBottom: 4 }]}>Verse of the day</Text>
      <Text style={[t.type.body, { color: text ? t.ink : t.mute }]}>{text || 'No verse yet today'}</Text>
    </Card>
  );
}

/** Where each area opens: the Personal and Work hubs. */
export const AREA_HREF: Record<string, Href> = { personal: '/personal' as Href, work: '/work' as Href };

function useAreaLines(): Record<string, string> {
  const notes = useIndex((ix) => ix.inFolder('notes'));
  const projects = useIndex((ix) => ix.inFolder('projects'));
  const tasks = useIndex((ix) => ix.inFolder('tasks'));
  const count = (list: IndexEntry[], area: string) => list.filter((e) => inArea(e, area)).length;
  return {
    personal: `${plural(count(notes, 'personal'), 'note')} · ${plural(count(projects, 'personal'), 'project')}`,
    work: `${plural(count(projects, 'work'), 'project')} · ${plural(count(tasks, 'work'), 'task')}`,
  };
}

export function AreasSection({ wide, onOpen, heading = true }: { wide: boolean; onOpen: Open; heading?: boolean }) {
  const t = useTheme();
  const lines = useAreaLines();
  return (
    <View style={{ gap: t.space.sm }}>
      {heading && (
        <Text accessibilityRole="header" style={[t.type.section, { color: t.onWall, marginLeft: 4, marginTop: t.space.sm }]}>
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

const COLLECTION_STAGE: Record<string, number> = { money: 8 };
/** The collections with a page of their own; the rest say which stage brings them. */
const COLLECTION_PAGE: Record<string, Href> = { god: '/god' as Href, health: '/health' as Href };
const collectionHref = (c: { id: string; name: string }): Href => COLLECTION_PAGE[c.id] ?? later(c.name, COLLECTION_STAGE[c.id] ?? 7);

export function CollectionsCard({ wide, onOpen }: { wide: boolean; onOpen: Open }) {
  const t = useTheme();
  return (
    <Card title="Collections" foldKey="home.collections">
      <View style={[styles.rowWrap, { rowGap: t.space.md }]}>
        {COLLECTIONS.map((c) => (
          <Pressable
            key={c.id}
            testID="collection-tile"
            accessibilityRole="button"
            accessibilityLabel={c.name}
            onPress={() => onOpen(collectionHref(c))}
            style={({ pressed }) => [
              styles.collection,
              { width: wide ? `${100 / COLLECTIONS.length}%` : '33.333%' },
              pressed && { opacity: 0.6 },
            ]}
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
  center: { alignItems: 'center' },
  linkRow: { flexDirection: 'row', alignItems: 'center', minHeight: 56 },
  godGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  godTile: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 10, minHeight: 76 },
  godHead: { flexDirection: 'row', alignItems: 'center', flexShrink: 1 },
  divider: { height: StyleSheet.hairlineWidth },
  rowWrap: { flexDirection: 'row', flexWrap: 'wrap' },
  collection: { alignItems: 'center', gap: 6, paddingHorizontal: 2 },
  collectionName: { fontSize: 13, fontWeight: '500', textAlign: 'center' },
});
