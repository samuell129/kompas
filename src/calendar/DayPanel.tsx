// One day beside or under the month (spec 8.10, restyled to the owner's mockup 2026-12-14): the weekday,
// the date and how many events, Add task; all-day events as tinted rows; then each timed event or task
// with its time and length, a coloured strip, place and area; the tasks due that day without a time;
// and the day's habit ring, which opens the daily note.
import { router, type Href } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../ui/Pressable';
import Svg, { Path } from 'react-native-svg';
import { useDayFields } from '../days/useDay';
import { AREAS, calendarAreaColor } from '../settings/sharedSettings';
import { useSharedSettings } from '../settings/useSharedSettings';
import { TaskRow } from '../tasks/TaskRow';
import { withAlpha } from '../ui/controls';
import { GlassCard, useControlFill } from '../ui/glass';
import { HabitRing } from '../ui/HabitRing';
import { tapSlop } from '../ui/tapSlop';
import { useTheme } from '../ui/useTheme';
import { holidayOn } from './holidays';
import { durationLabel, type DayItem } from './layout';
import { STRIP, tintFill } from './tint';
import { shrink } from '../ui/press';
import { SECTION_HEADING } from '../ui/heading';

export const longDay = (day: string) =>
  new Date(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10))).toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

const dateOf = (day: string) => new Date(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)));
const localDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const weekdayName = (day: string) => dateOf(day).toLocaleDateString('en-GB', { weekday: 'long' });
const dayMonth = (day: string) => dateOf(day).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });

function Pin({ color }: { color: string }) {
  return (
    <Svg width={10} height={12} viewBox="0 0 10 12">
      <Path d="M5 0.8 C2.7 0.8 1 2.5 1 4.7 C1 7.6 5 11.2 5 11.2 C5 11.2 9 7.6 9 4.7 C9 2.5 7.3 0.8 5 0.8 Z" fill={color} />
      <Path d="M5 3.3 A1.4 1.4 0 1 0 5 6.1 A1.4 1.4 0 1 0 5 3.3 Z" fill="#ffffff" opacity={0.85} />
    </Svg>
  );
}

export function SmallButton({ label, accessibilityLabel, onPress }: { label: string; accessibilityLabel?: string; onPress: () => void }) {
  const t = useTheme();
  const fill = useControlFill();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      hitSlop={tapSlop(32)}
      onPress={onPress}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        styles.small,
        {
          backgroundColor: hovered ? t.line : fill,
          borderColor: t.line,
        },
        shrink(pressed),
      ]}
    >
      <Text style={{ color: t.ink, fontSize: 13, fontWeight: '600' }}>{label}</Text>
    </Pressable>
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
  now,
  onOpen,
  onAddTask,
  onNewEvent,
  areaName,
  areaColor,
}: {
  day: string;
  items: DayItem[];
  now: Date;
  onOpen: (item: DayItem) => void;
  onAddTask: (day: string) => void;
  onNewEvent: (day: string) => void;
  /** The area a calendar belongs to, by name; undefined when it has none. */
  areaName?: (calendarId: string) => string | undefined;
  areaColor?: (calendarId: string) => string | undefined;
}) {
  const t = useTheme();
  const { habits } = useSharedSettings();
  const fields = useDayFields(day);
  const holiday = holidayOn(day);
  const allDay = items.filter((i) => i.kind === 'event' && i.time === null);
  const timed = items.filter((i) => i.time !== null);
  const due = items.filter((i) => i.kind === 'task' && i.time === null);
  const eventCount = items.filter((i) => i.kind === 'event').length;
  const isToday = day === localDay(now);
  const nowAt = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const sub = [dayMonth(day), holiday, eventCount === 1 ? '1 event' : `${eventCount} events`].filter(Boolean).join(', ');

  return (
    <GlassCard testID="day-panel" style={{ gap: t.space.md }}>
      <View style={styles.head}>
        {/* The name never breaks mid-word: in a narrow panel the buttons wrap under it instead. */}
        <View style={styles.titleBox}>
          <Text {...SECTION_HEADING} numberOfLines={1} style={[styles.title, { color: t.ink }]}>
            {isToday ? 'Today' : weekdayName(day)}
          </Text>
          <Text style={{ color: t.mute, fontSize: 13 }}>{sub}</Text>
        </View>
        <View style={styles.buttons}>
          <SmallButton label="+ Event" accessibilityLabel="New event" onPress={() => onNewEvent(day)} />
          <SmallButton label="+ Add task" accessibilityLabel="Add task" onPress={() => onAddTask(day)} />
        </View>
      </View>

      {allDay.map((e) => {
        const c = e.color ?? t.fill;
        return (
          <Pressable
            key={`${e.calendarId}/${e.id}`}
            accessibilityRole="button"
            onPress={() => onOpen(e)}
            style={[styles.allDay, { backgroundColor: tintFill(c, t.dark), borderLeftColor: c }]}
          >
            <Text numberOfLines={1} style={{ color: t.ink, fontWeight: '700', flex: 1 }}>
              {e.title}
            </Text>
            <Text style={{ color: t.mute, fontSize: 13 }}>All day</Text>
          </Pressable>
        );
      })}

      {timed.length === 0 && allDay.length === 0 && !isToday && <Text style={{ color: t.mute }}>No events</Text>}

      {/* Today: a red line at the current time among the day's times (owner, 2026-12-14). */}
      <TimedRows items={timed} now={now} onOpen={onOpen} areaName={areaName} areaColor={areaColor} nowAt={isToday ? nowAt : undefined} />

      <View style={[styles.section, { borderTopColor: t.line }]}>
        {/* Not "Due": a task planned for this day may be due on another (review of 22 Dec). */}
        <View style={styles.dueHead}>
          <Text style={{ color: t.ink, fontWeight: '700', fontSize: 15 }}>{isToday ? 'Tasks today' : 'Tasks'}</Text>
          <View style={[styles.count, { borderColor: t.line }]}>
            <Text style={{ color: t.mute, fontSize: 11, fontWeight: '600' }}>{due.length}</Text>
          </View>
        </View>
        {due.length === 0 ? (
          <Text style={{ color: t.mute }}>{timed.some((i) => i.kind === 'task') ? 'No other tasks.' : 'No tasks.'}</Text>
        ) : (
          due.map((i) => <TaskRow key={i.id} task={i.task!} now={now} onOpen={() => onOpen(i)} />)
        )}
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Habits, open the daily note"
        onPress={() => router.push(`/day/${day}` as Href)}
        style={[styles.section, styles.habits, { borderTopColor: t.line }]}
      >
        <View testID="day-ring">
          <HabitRing habits={habits} day={day} fields={fields} size={40} stroke={5} />
        </View>
        <View style={{ gap: 1 }}>
          <Text style={{ color: t.ink, fontWeight: '700', fontSize: 15 }}>Habits</Text>
          <Text style={{ color: t.mute, fontSize: 12 }}>Open the daily note</Text>
        </View>
      </Pressable>
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: 8 },
  titleBox: { flexGrow: 1, flexShrink: 1, flexBasis: 150, gap: 2 },
  title: { fontSize: 22, fontWeight: '800' },
  buttons: { flexDirection: 'row', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' },
  small: { borderRadius: 999, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 12, minHeight: 32, justifyContent: 'center' },
  allDay: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 8,
    borderLeftWidth: STRIP,
    paddingHorizontal: 10,
    minHeight: 32,
  },
  timedRow: { flexDirection: 'row', gap: 10, alignItems: 'stretch' },
  when: { width: 50, gap: 1, paddingTop: 1 },
  whenLarge: { width: 64, gap: 3 },
  strip: { width: STRIP, borderRadius: 2 },
  place: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  pill: { alignSelf: 'flex-start', borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2, marginTop: 2 },
  pillLarge: { borderRadius: 999, paddingHorizontal: 11, paddingVertical: 4 },
  section: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 12, gap: 6 },
  dueHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  count: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  habits: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  nowRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  nowDot: { width: 8, height: 8, borderRadius: 4, marginRight: -10 },
  nowLine: { flex: 1, height: 1.5 },
});
