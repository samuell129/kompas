// The God home (spec 8.14, owner's draft docs/mockups/stage6-god-home.png): the verse of the day with
// "Save to Bible verses", Bible reading this week, the four sections, church events from the
// calendars, and what's left to read or do.
import { reflectionLine } from './reflectionLine';
import type { Href } from 'expo-router';
import { useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { NavRow, RowGroup } from '../ui/Rows';
import { TextButton } from '../ui/SectionTitle';
import { useSplit } from '../ui/Sheet';
import { WeekDots } from '../ui/WeekDots';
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
import { Columns } from '../ui/Columns';
import { GlassCard } from '../ui/glass';
import { useNow } from '../ui/useNow';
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
import { itemHref, SectionTiles, useGodList } from './godUi';
import { PageScroll } from '../ui/PageScroll';
import { saveOrTell } from '../ui/notice';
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
  const wide = useSplit();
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
      sub: studies.length ? `${plural(studies.length, 'study passage')}, ${verses.length} saved` : `${verses.length || 'None'} saved`,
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
      sub: nextLesson ? `Kids’ class ${shortDate(nextLesson.date)}` : lessons.length ? plural(lessons.length, 'lesson') : 'No lessons yet',
    },
  ];

  const keep = (
    <RowGroup title="Keep going" foldKey="god.keep" testID="keep-going">
      {unread.slice(0, 3).map((r) => (
        <NavRow key={r.id} title={r.name} sub="Reflection, not read yet" onPress={() => onOpen(itemHref(r.id))} />
      ))}
      {churchTasks.slice(0, 3).map((x) => (
        <NavRow key={x.id} title={x.title} sub="Church, task" onPress={() => onOpen(`/task/${x.id}` as Href)} />
      ))}
      {!unread.length && !churchTasks.length && <Quiet text="All read and nothing open in Church." />}
    </RowGroup>
  );
  const coming = <ComingUp events={church} today={today} note={note} onOpen={onOpen} />;
  const line = <View style={[styles.line, { backgroundColor: t.line }]} />;

  return (
    <PageScroll contentContainerStyle={[styles.content, { gap: t.space.md }]} keyboardShouldPersistTaps="handled">
      <AreaHeader
        picture="GOD.webp"
        title="God"
        sub={longDay(today)}
        action={{
          label: 'Open Bible',
          onPress: () => void Linking.openURL('https://www.bible.com/'),
          phone: { in: 'top', icon: ['menu_book', 'book'] },
        }}
        links={[homeLink(() => onOpen('/' as Href))]}
      />
      <Verse today={today} />
      {wide && line}
      <SectionTiles tiles={tiles} onOpen={onOpen} />
      {wide && line}
      {wide ? (
        <Columns sizes={[1, 1, 1]}>
          <Reading today={today} wide />
          {keep}
          {coming}
        </Columns>
      ) : (
        <>
          <Reading today={today} />
          {keep}
          {coming}
        </>
      )}
    </PageScroll>
  );
}

const Quiet = ({ text }: { text: string }) => {
  const t = useTheme();
  return <Text style={[styles.quiet, { color: t.mute }]}>{text}</Text>;
};

function Verse({ today }: { today: string }) {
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
    <GlassCard style={styles.verse}>
      <Text accessibilityRole="header" aria-level={2} style={[styles.small, { color: t.mute }]}>
        Verse of the day
      </Text>
      {text ? (
        <>
          <Text style={[styles.words, { color: t.ink }]}>{text}</Text>
          <View style={styles.inline}>
            {!!ref && <Text style={[styles.small, { color: t.mute }]}>{ref}</Text>}
            {saved ? (
              <Text style={[styles.small, { color: t.mute }]}>Saved to Bible verses</Text>
            ) : (
              <TextButton label="Save to Bible verses" onPress={() => void save()} />
            )}
          </View>
        </>
      ) : (
        <Quiet text="No verse yet today." />
      )}
    </GlassCard>
  );
}

function Reading({ today, wide }: { today: string; wide?: boolean }) {
  const t = useTheme();
  const days = useDays();
  const byKey = daysByKey(useIndex((ix) => ix.inFolder('days')));
  const { days: week, streak } = bibleWeek(byKey, today);
  const tick = (key: string, done: boolean) =>
    void saveOrTell(
      'Bible reading not saved',
      () => days.update(key, (f) => withField(f, habitKey(BIBLE_HABIT), done ? undefined : true)),
      { key: `day:${key}` },
    );
  const row = `${plural(streak, 'day', 'days')} in a row`;
  return (
    <Card
      title="Bible reading"
      right={wide ? undefined : <Text style={[styles.small, { color: t.onWall2 }]}>{row}</Text>}
      bodyStyle={styles.reading}
    >
      {wide && <Text style={[styles.small, { color: t.mute }]}>{`${row}. Tap a day when you've read.`}</Text>}
      <WeekDots
        days={week.map((d, i) => ({ key: d.key, short: WEEKDAYS[i], label: `Read the Bible on ${longDay(d.key)}`, done: d.done }))}
        today={today}
        color={t.fill}
        onToggle={(d) => tick(d.key, d.done)}
      />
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
    <RowGroup title="Coming up" foldKey="god.events">
      {note && <Quiet text={note} />}
      {!note && !events.length && <Quiet text="No church events in the next 30 days." />}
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
    </RowGroup>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 120, maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center' },
  verse: { gap: 8 },
  words: { fontSize: 20, lineHeight: 28, fontWeight: '600', maxWidth: 860 },
  small: { fontSize: 14, lineHeight: 20 },
  inline: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10 },
  reading: { gap: 6 },
  quiet: { fontSize: 16, lineHeight: 22, paddingVertical: 10 },
  line: { height: StyleSheet.hairlineWidth, marginVertical: 4 },
});
