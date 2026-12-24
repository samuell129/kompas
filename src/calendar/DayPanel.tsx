// One day beside or under the month (spec 8.10; Apple redesign, 24 Dec 2026): the day, its events with their time, a
// coloured strip, place and area; its tasks (on today the late ones too); and the day's habits, which open the daily note.
import { router, type Href } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../ui/Pressable';
import Svg, { Path } from 'react-native-svg';
import { dayScore } from '../days/dayFields';
import { useDayFields } from '../days/useDay';
import { AREAS, calendarAreaColor } from '../settings/sharedSettings';
import { useSharedSettings } from '../settings/useSharedSettings';
import type { Task } from '../tasks/task';
import { TaskRow } from '../tasks/TaskRow';
import { withAlpha } from '../ui/controls';
import { GlassCard } from '../ui/glass';
import { NavRow, RowGroup } from '../ui/Rows';
import { SectionTitle, TextButton } from '../ui/SectionTitle';
import { useTheme } from '../ui/useTheme';
import { holidayOn } from './holidays';
import { durationLabel, type DayItem } from './layout';
import { STRIP } from './tint';
import { SECTION_HEADING } from '../ui/heading';

export const longDay = (day: string) =>
  new Date(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10))).toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

const localDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const plural = (n: number, word: string) => `${n} ${n === 1 ? word : `${word}s`}`;

function Pin({ color }: { color: string }) {
  return (
    <Svg width={10} height={12} viewBox="0 0 10 12">
      <Path d="M5 0.8 C2.7 0.8 1 2.5 1 4.7 C1 7.6 5 11.2 5 11.2 C5 11.2 9 7.6 9 4.7 C9 2.5 7.3 0.8 5 0.8 Z" fill={color} />
      <Path d="M5 3.3 A1.4 1.4 0 1 0 5 6.1 A1.4 1.4 0 1 0 5 3.3 Z" fill="#ffffff" opacity={0.85} />
    </Svg>
  );
}

/**
 * Timed events and tasks as rows: time and length, a coloured strip, then the title, place and area
 * (a task shows as its row). With `nowAt` ("10:42"), a red "now" line sits where the time falls.
 */
export function TimedRows({
  items,
  now,
  onOpen,
  areaName,
  areaColor,
  nowAt,
  testID,
  large,
}: {
  items: DayItem[];
  now: Date;
  onOpen: (item: DayItem) => void;
  areaName?: (calendarId: string) => string | undefined;
  areaColor?: (calendarId: string) => string | undefined;
  nowAt?: string;
  testID?: string;
  /** The phone week's bigger type (owner's mockup 2026-12-14). */
  large?: boolean;
}) {
  const t = useTheme();
  const f = large
    ? { time: 16, len: 14, title: 18, place: 15, pill: 14, gap: 22 }
    : { time: 13, len: 11, title: 15, place: 12, pill: 11, gap: 16 };
  const pill = (name: string, color: string) => (
    <View style={[styles.pill, large && styles.pillLarge, { backgroundColor: withAlpha(color, t.dark ? 0.28 : 0.2) }]}>
      <Text style={{ color: t.ink, fontSize: f.pill, fontWeight: '600' }}>{name}</Text>
    </View>
  );
  const nowIndex =
    nowAt === undefined
      ? -1
      : (() => {
          const i = items.findIndex((x) => (x.time ?? '') > nowAt);
          return i === -1 ? items.length : i;
        })();
  const nowLine = (
    <View key="now" testID="now-line" style={styles.nowRow}>
      <Text style={[styles.when, large && styles.whenLarge, { color: t.danger, fontWeight: '700', fontSize: large ? 15 : 12 }]}>
        {nowAt}
      </Text>
      <View style={[styles.nowDot, { backgroundColor: t.danger }]} />
      <View style={[styles.nowLine, { backgroundColor: t.danger }]} />
    </View>
  );

  const rows = items.map((i) => {
    const isTask = i.kind === 'task';
    const color = isTask ? (calendarAreaColor(i.task?.area) ?? t.fill) : (i.color ?? t.fill);
    const area = isTask ? AREAS.find((a) => a.id === i.task?.area)?.name : areaName?.(i.calendarId ?? '');
    const areaC = isTask ? color : (areaColor?.(i.calendarId ?? '') ?? color);
    return (
      <View key={`${i.kind}:${i.calendarId ?? ''}:${i.id}`} style={styles.timedRow}>
        <View style={[styles.when, large && styles.whenLarge]}>
          <Text style={{ color: t.ink, fontWeight: '700', fontSize: f.time }}>{i.time}</Text>
          <Text style={{ color: t.mute, fontSize: f.len }}>{durationLabel(i.time!, i.end)}</Text>
        </View>
        <View style={[styles.strip, { backgroundColor: color }]} />
        {isTask ? (
          <View style={{ flex: 1 }}>
            <TaskRow task={i.task!} now={now} onOpen={() => onOpen(i)} />
          </View>
        ) : (
          <Pressable accessibilityRole="button" onPress={() => onOpen(i)} style={{ flex: 1, gap: large ? 6 : 3 }}>
            <Text style={{ color: t.ink, fontWeight: '700', fontSize: f.title }}>{i.title}</Text>
            {i.event?.location ? (
              <View style={styles.place}>
                <Pin color={t.mute} />
                <Text numberOfLines={1} style={{ color: t.mute, fontSize: f.place, flexShrink: 1 }}>
                  {i.event.location}
                </Text>
              </View>
            ) : null}
            {/* The area in words too, not only the strip's colour (Apple: more than colour alone). */}
            {area ? pill(area, areaC) : null}
          </Pressable>
        )}
      </View>
    );
  });
  if (nowIndex >= 0) rows.splice(nowIndex, 0, nowLine);
  return (
    <View testID={testID} style={{ gap: f.gap }}>
      {rows}
    </View>
  );
}

export function DayPanel({
  day,
  items,
  late = [],
  now,
  onOpen,
  onAddTask,
  areaName,
  areaColor,
}: {
  day: string;
  items: DayItem[];
  /** Today only: the tasks of earlier days still open, first in the list. */
  late?: Task[];
  now: Date;
  onOpen: (item: DayItem) => void;
  onAddTask: (day: string) => void;
  /** The area a calendar belongs to, by name; undefined when it has none. */
  areaName?: (calendarId: string) => string | undefined;
  areaColor?: (calendarId: string) => string | undefined;
}) {
  const t = useTheme();
  const { habits } = useSharedSettings();
  const fields = useDayFields(day);
  const score = dayScore(fields, habits, day);
  const holiday = holidayOn(day);
  const allDay = items.filter((i) => i.kind === 'event' && i.time === null);
  const timed = items.filter((i) => i.time !== null);
  const due = items.filter((i) => i.kind === 'task' && i.time === null);
  const eventCount = items.filter((i) => i.kind === 'event').length;
  const taskCount = items.length - eventCount + late.length;
  const isToday = day === localDay(now);
  const nowAt = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const sub = [holiday, plural(eventCount, 'event'), plural(taskCount, 'task')].filter(Boolean).join(', ');

  return (
    <View testID="day-panel" style={{ gap: 6 }}>
      <View style={styles.head}>
        <Text {...SECTION_HEADING} style={[t.type.section, { color: t.onWall }]}>
          {isToday ? 'Today' : longDay(day)}
        </Text>
        <Text style={{ color: t.onWall2, fontSize: 14 }}>{isToday ? `${longDay(day)}, ${sub}` : sub}</Text>
      </View>

      <GlassCard style={{ gap: t.space.md }}>
        {allDay.map((e) => (
          <Pressable
            key={`${e.calendarId}/${e.id}`}
            accessibilityRole="button"
            accessibilityLabel={`${e.title}, all day`}
            onPress={() => onOpen(e)}
            style={styles.timedRow}
          >
            <View style={styles.when}>
              <Text style={{ color: t.mute, fontSize: 12 }}>All day</Text>
            </View>
            <View style={[styles.strip, { backgroundColor: e.color ?? t.fill }]} />
            <Text style={{ color: t.ink, fontWeight: '700', fontSize: 16, flex: 1 }}>{e.title}</Text>
          </Pressable>
        ))}
        {timed.length === 0 && allDay.length === 0 && !isToday && <Text style={{ color: t.mute }}>No events</Text>}
        {/* Today: a red line at the current time among the day's times (owner, 2026-12-14). */}
        <TimedRows items={timed} now={now} onOpen={onOpen} areaName={areaName} areaColor={areaColor} nowAt={isToday ? nowAt : undefined} />
      </GlassCard>

      <SectionTitle title="Tasks" right={<TextButton label="New task" accessibilityLabel="Add task" onPress={() => onAddTask(day)} />} />
      <GlassCard style={{ gap: 6 }}>
        {due.length + late.length === 0 && (
          <Text style={{ color: t.mute }}>{timed.some((i) => i.kind === 'task') ? 'No other tasks.' : 'No tasks.'}</Text>
        )}
        {late.map((x) => (
          <TaskRow key={x.id} task={x} now={now} onOpen={() => onOpen({ kind: 'task', id: x.id, title: x.title, time: null, task: x })} />
        ))}
        {due.map((i) => (
          <TaskRow key={i.id} task={i.task!} now={now} onOpen={() => onOpen(i)} />
        ))}
      </GlassCard>

      <SectionTitle title="Habits" />
      <RowGroup>
        <NavRow
          testID="day-habits"
          title={score.total ? `${score.done} of ${score.total} done` : 'No habits'}
          value="Daily note"
          label={`Habits, ${score.done} of ${score.total} done, open the daily note`}
          onPress={() => router.push(`/day/${day}` as Href)}
        />
      </RowGroup>
    </View>
  );
}

const styles = StyleSheet.create({
  // Clear of the page's ⋮ button at the sheet's corner.
  head: { gap: 2, paddingRight: 44 },
  timedRow: { flexDirection: 'row', gap: 10, alignItems: 'stretch' },
  when: { width: 50, gap: 1, paddingTop: 1 },
  whenLarge: { width: 64, gap: 3 },
  strip: { width: STRIP, borderRadius: 2 },
  place: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  pill: { alignSelf: 'flex-start', borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2, marginTop: 2 },
  pillLarge: { borderRadius: 999, paddingHorizontal: 11, paddingVertical: 4 },
  nowRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  nowDot: { width: 8, height: 8, borderRadius: 4, marginRight: -10 },
  nowLine: { flex: 1, height: 1.5 },
});
