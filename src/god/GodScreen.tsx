// The God home (spec 8.14, owner's draft docs/mockups/stage6-god-home.png): the verse of the day with
// "Save to Bible verses", Bible reading this week, the four sections, church events from the
// calendars, and what's left to read or do.
import { reflectionLine } from './reflectionLine';
import type { Href } from 'expo-router';
import { useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../ui/Pressable';
import { monthsCovering, useMonthEvents } from '../calendar/EventsProvider';
import { statusNote } from '../calendar/CalendarScreen';
import { eventDays } from '../calendar/event';
import { useVerseOfTheDay } from '../calendar/useVerse';
import { upcomingEvents } from '../areas/areaStats';
import { AreaHeader } from '../areas/hubTiles';
import { EventRow, MAX_EVENTS } from '../areas/hubParts';
import { useIndex } from '../data/useIndex';
import { addDays, dayKey, parseKey } from '../days/dates';
import { daysByKey } from '../days/habitStats';
import { habitKey, withField } from '../days/dayFields';
import { dayPath } from '../days/days';
import { useDays } from '../notes/NotesContext';
import { useRecords } from '../records/useRecords';
import { areaOfCalendar, calendarAreaColor } from '../settings/sharedSettings';
import { useSharedSettings } from '../settings/useSharedSettings';
import { useTasks } from '../tasks/TasksScreen';
import { Card } from '../ui/Card';
import { CardGrid, Span } from '../ui/CardGrid';
import { GlassCard } from '../ui/glass';
import { useNow } from '../ui/useNow';
import { tapSlop } from '../ui/tapSlop';
import { useTheme } from '../ui/useTheme';
import { PAGE_MAX } from '@/src/ui/pageWidth';
import {
  BIBLE_HABIT,
  bibleWeek,
  CHURCH_WORDS,
  GOD_FOLDERS,
  isChurchEvent,
  nextDated,
  shortDate,
  splitVerse,
  toLesson,
  toReflection,
  toSetlist,
  toSong,
  toStudy,
  toVerse,
} from './godModel';
import { Empty, GodRow, itemHref, SectionTiles, useGodList } from './godUi';
import { PageScroll } from '../ui/PageScroll';
import { saveOrTell } from '../ui/notice';
import { shrink } from '../ui/press';
import { underWhite } from '../ui/readable';
import { homeLink } from '../ui/PageHeader';

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** "Wednesday 17 December" (built by hand: engines differ on the comma). */
const longDay = (key: string) => {
  const d = parseKey(key);
  return `${d.toLocaleDateString('en-GB', { weekday: 'long' })} ${d.getDate()} ${d.toLocaleDateString('en-GB', { month: 'long' })}`;
};
const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

export function GodScreen({ onOpen }: { onOpen: (href: Href) => void }) {
  const t = useTheme();
  const today = dayKey(useNow(60_000));
  const studies = useGodList(GOD_FOLDERS.studies, toStudy);
  const verses = useGodList(GOD_FOLDERS.verses, toVerse);
  const reflections = useGodList(GOD_FOLDERS.reflections, toReflection);
  const songs = useGodList(GOD_FOLDERS.songs, toSong);
  const setlists = useGodList(GOD_FOLDERS.setlists, toSetlist);
  const lessons = useGodList(GOD_FOLDERS.lessons, toLesson);
  const tasks = useTasks();
  const { events, status, loadedAt } = useMonthEvents(monthsCovering(today, addDays(today, 29)));

  const unread = reflections.filter((r) => !r.readOn).sort((a, b) => a.name.localeCompare(b.name, 'cs'));
  const churchTasks = tasks.filter((x) => x.area === 'god' && x.status !== 'done');
  const nextSet = nextDated(setlists, today);
  const nextLesson = nextDated(lessons, today);
  const church = upcomingEvents(events, today, 30, (e) => isChurchEvent(e.title, CHURCH_WORDS));
  const note = statusNote(status, loadedAt);

  const tiles = [
    {
      label: 'Bible verses',
      picture: 'BIBLE VERSES.webp',
      href: '/bible',
      sub: `${plural(studies.length, 'study passage')}, ${verses.length} saved`,
    },
    {
      label: 'Reflections',
      picture: 'ZAMYSLENI.webp',
      href: '/zamysleni',
      sub: reflectionLine(reflections.length, unread.length),
    },
    {
      label: 'Worship',
      picture: 'WORSHIP.webp',
      href: '/worship',
      sub: `${plural(songs.length, 'song')}${nextSet ? `, next setlist ${shortDate(nextSet.date)}` : ''}`,
    },
    {
      label: 'Church',
      picture: 'SBOR.webp',
      href: '/sbor',
      sub: nextLesson ? `Kids’ class ${shortDate(nextLesson.date)}` : plural(lessons.length, 'lesson'),
    },
  ];

  return (
    <PageScroll contentContainerStyle={[styles.content, { gap: t.space.md }]} keyboardShouldPersistTaps="handled">
      <AreaHeader
        picture="GOD.webp"
        title="God"
        sub={longDay(today)}
        action={{
          label: 'Open Bible ↗',
          onPress: () => void Linking.openURL('https://www.bible.com/'),
          phone: { in: 'top', icon: ['menu_book', 'book'] },
        }}
        links={[homeLink(() => onOpen('/' as Href))]}
      />
      <CardGrid>
        <Span s={8}>
          <VerseCard today={today} />
        </Span>
        <Span s={4}>
          <ReadingCard today={today} />
        </Span>
        <Span s={12}>
          <GlassCard style={{ padding: t.space.md }}>
            <SectionTiles tiles={tiles} onOpen={onOpen} />
          </GlassCard>
        </Span>
        <Span s={6}>
          <ComingUp events={church} today={today} note={note} onOpen={onOpen} />
        </Span>
        <Span s={6}>
          <Card title="Keep going" foldKey="god.keep" style={{ flex: 1 }}>
            <View testID="keep-going">
              {unread.slice(0, 3).map((r) => (
                <GodRow key={r.id} title={r.name} line="Reflection, not read yet" onPress={() => onOpen(itemHref(r.id))} />
              ))}
              {churchTasks.slice(0, 3).map((x) => (
                <GodRow key={x.id} title={x.title} line="Church, task" onPress={() => onOpen(`/task/${x.id}` as Href)} />
              ))}
              {!unread.length && !churchTasks.length && <Empty text="All read and nothing open in Church." />}
            </View>
          </Card>
        </Span>
      </CardGrid>
    </PageScroll>
  );
}

function VerseCard({ today }: { today: string }) {
  const t = useTheme();
  const records = useRecords();
  useVerseOfTheDay(today, true);
  const raw = useIndex((ix) => ix.byPath(dayPath(today))?.fields.verse);
  const { text, ref } = splitVerse(typeof raw === 'string' ? raw : '');
  const [saved, setSaved] = useState(false);
  const save = async () => {
    const name = ref || `Verse ${today}`;
    await records.create(GOD_FOLDERS.verses, 'verse', name, { name, ref, date: today }, `> ${text}\n`);
    setSaved(true);
  };
  return (
    <Card title="Verse of the day" style={{ flex: 1 }}>
      {text ? (
        <View style={{ gap: t.space.sm }}>
          <Text style={[t.type.body, styles.quote, { color: t.ink }]}>{text}</Text>
          <View style={styles.inline}>
            {!!ref && <Text style={[t.type.small, { color: t.mute, fontWeight: '600' }]}>{ref}</Text>}
            {saved ? (
              <Text style={[t.type.small, { color: t.mute }]}>Saved to Bible verses</Text>
            ) : (
              <Pressable accessibilityRole="button" accessibilityLabel="Save to Bible verses" onPress={() => void save()} hitSlop={8}>
                <Text style={[t.type.small, { color: t.link, fontWeight: '600' }]}>Save to Bible verses</Text>
              </Pressable>
            )}
          </View>
        </View>
      ) : (
        <Empty text="No verse yet today." />
      )}
    </Card>
  );
}

function ReadingCard({ today }: { today: string }) {
  const t = useTheme();
  const days = useDays();
  const byKey = daysByKey(useIndex((ix) => ix.inFolder('days')));
  const color = useSharedSettings().habits.find((h) => h.id === BIBLE_HABIT)?.color ?? t.fill;
  const { days: week, streak } = bibleWeek(byKey, today);
  const tick = (key: string, done: boolean) =>
    void saveOrTell(
      'Bible reading not saved',
      () => days.update(key, (f) => withField(f, habitKey(BIBLE_HABIT), done ? undefined : true)),
      { key: `day:${key}` },
    );
  return (
    <Card title="Bible reading" style={{ flex: 1 }}>
      <Text style={[t.type.section, { color: t.ink }]}>{plural(streak, 'day', 'days')} in a row</Text>
      <View style={[styles.week, { marginTop: t.space.sm }]}>
        {week.map((d, i) => (
          <Pressable
            key={d.key}
            accessibilityRole="checkbox"
            accessibilityLabel={`Read the Bible on ${longDay(d.key)}`}
            accessibilityState={{ checked: d.done, disabled: d.key > today }}
            disabled={d.key > today}
            hitSlop={tapSlop(34)}
            onPress={() => tick(d.key, d.done)}
            style={({ pressed }) => [
              styles.dayPill,
              { backgroundColor: d.done ? underWhite(color) : t.glass2, borderColor: d.key === today ? color : t.edge },
              d.key > today && { opacity: 0.45 },
              shrink(pressed),
            ]}
          >
            <Text style={[t.type.small, { color: d.done ? t.onFill : t.mute, fontWeight: '600' }]}>{WEEKDAYS[i]}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={[t.type.small, { color: t.mute, marginTop: t.space.sm }]}>{"Tap a day when you've read"}</Text>
    </Card>
  );
}

function ComingUp({
  events,
  today,
  note,
  onOpen,
}: {
  events: ReturnType<typeof upcomingEvents>;
  today: string;
  note: string | null;
  onOpen: (href: Href) => void;
}) {
  const t = useTheme();
  const settings = useSharedSettings();
  return (
    <Card title="Coming up" foldKey="god.events" style={{ flex: 1 }}>
      <View style={{ gap: 6 }}>
        {note && <Text style={[t.type.small, { color: t.mute }]}>{note}</Text>}
        {!note && !events.length && <Empty text="No church events in the next 30 days." />}
        {events.slice(0, MAX_EVENTS).map((e) => {
          const d = eventDays(e).find((x) => x >= today) ?? today;
          return (
            <EventRow
              key={`${e.calendarId}/${e.id}`}
              e={e}
              d={d}
              color={calendarAreaColor(areaOfCalendar(settings, e.calendarId)) ?? e.color ?? t.fill}
              day={d === today ? 'today' : shortDate(d)}
              onOpen={onOpen}
            />
          );
        })}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 120, maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center' },
  quote: { fontSize: 18, lineHeight: 27, fontStyle: 'italic' },
  inline: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  week: { flexDirection: 'row', gap: 4 },
  dayPill: { flex: 1, height: 34, borderRadius: 9, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5 },
});
