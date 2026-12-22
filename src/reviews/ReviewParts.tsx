// Pieces the review bodies share (owner's mockups 2026-12-14): the period's habit ring and numbers,
// its tasks in two groups, its events by day as tinted rows.
import type { Href } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { monthsCovering, useMonthEvents } from '../calendar/EventsProvider';
import { statusNote } from '../calendar/CalendarScreen';
import { eventDays, type CalEvent } from '../calendar/event';
import { STRIP, tintFill } from '../calendar/tint';
import { parseKey } from '../days/dates';
import { useTasks } from '../tasks/TasksScreen';
import { dateOf, isOverdue, type Task } from '../tasks/task';
import { Section } from '../tasks/TaskScreen';
import { ProgressRing } from '../ui/ProgressRing';
import { useNow } from '../ui/useNow';
import { useTheme } from '../ui/useTheme';
import type { Period } from './period';
import { areaOfCalendar, calendarAreaColor } from '../settings/sharedSettings';
import { useSharedSettings } from '../settings/useSharedSettings';
import { rowPress, shrink } from '../ui/press';

const inPeriod = (p: Period, when?: string) => when !== undefined && dateOf(when) >= p.start && dateOf(when) <= p.end;
/** "1 Dec". */
export const shortDate = (when: string) => parseKey(dateOf(when)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
/** "Monday 14 Dec". */
const dayHead = (d: string) =>
  parseKey(d).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' }).replace(',', '');
export const HABIT_GREEN = '#34C759';
const ORANGE = '#FF9500';

/** Open tasks due or planned in the period, and tasks completed in it. */
export function periodTasks(tasks: Task[], p: Period): { due: Task[]; done: Task[] } {
  const when = (x: Task) => (inPeriod(p, x.due) ? x.due : x.planned) ?? '';
  return {
    due: tasks
      .filter((x) => x.status !== 'done' && (inPeriod(p, x.due) || inPeriod(p, x.planned)))
      .sort((a, b) => when(a).localeCompare(when(b))),
    done: tasks
      .filter((x) => x.status === 'done' && inPeriod(p, x.completed))
      .sort((a, b) => (a.completed ?? '').localeCompare(b.completed ?? '')),
  };
}

/** The average habit percent as a green ring with "habits" under the number, or an empty ring when no day started. */
export function PercentRing({ percent, size = 56 }: { percent: number | null; size?: number }) {
  const t = useTheme();
  if (percent === null) {
    return (
      <View
        accessible
        role="img"
        accessibilityLabel="No day started"
        style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}
      >
        <View
          style={{ width: size * 0.8, height: size * 0.8, borderRadius: size, borderWidth: Math.round(size / 10), borderColor: t.line }}
        />
      </View>
    );
  }
  return <ProgressRing percent={percent} size={size} stroke={Math.round(size / 10)} color={HABIT_GREEN} caption="habits" />;
}

function Dot({ color }: { color: string }) {
  return <View style={[styles.dot, { backgroundColor: color }]} />;
}

function TaskLine({ task, now, done, onOpen }: { task: Task; now: Date; done?: boolean; onOpen: (id: string) => void }) {
  const t = useTheme();
  const late = !done && isOverdue(task, now);
  const when = done ? task.completed : (task.due ?? task.planned);
  const label = when ? (done ? shortDate(when) : `${task.due ? 'due' : 'planned'} ${shortDate(when)}`) : '';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open ${task.title}`}
      onPress={() => onOpen(task.id)}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        styles.taskLine,
        { borderTopColor: t.line },
        hovered && { backgroundColor: t.glass2 },
        rowPress(pressed),
      ]}
    >
      <Text numberOfLines={1} style={{ color: t.ink, fontSize: 14, flex: 1 }}>
        {task.title}
      </Text>
      <Text style={{ color: late ? t.danger : t.mute, fontSize: 12 }}>{label}</Text>
    </Pressable>
  );
}

export function PeriodTasks({ period: p, onOpen }: { period: Period; onOpen: (href: Href) => void }) {
  const t = useTheme();
  const now = useNow(60_000);
  const { due, done } = periodTasks(useTasks(), p);
  const open = (id: string) => onOpen(`/task/${id}` as Href);
  const span = p.kind === 'week' ? 'this week' : p.kind === 'month' ? 'this month' : 'in this period';
  const right = p.kind === 'week' ? `${done.length} done` : `${done.length} done, ${due.length} open`;
  return (
    <Section title="Tasks" fill right={<Text style={{ color: t.mute, fontSize: 14 }}>{right}</Text>}>
      <View testID="review-tasks" style={{ gap: 4 }}>
        {due.length === 0 && done.length === 0 && (
          <Text style={{ color: t.mute, fontSize: 15 }}>{`No tasks due, planned or done ${span}.`}</Text>
        )}
        {due.length > 0 && (
          <View style={styles.groupHead}>
            <Dot color={ORANGE} />
            <Text style={[styles.groupText, { color: t.ink }]}>{`Due or planned ${span}, ${due.length}`}</Text>
          </View>
        )}
        {due.map((x) => (
          <TaskLine key={x.id} task={x} now={now} onOpen={open} />
        ))}
        {done.length > 0 && (
          <View style={[styles.groupHead, due.length > 0 && { marginTop: 12 }]}>
            <Dot color={HABIT_GREEN} />
            <Text style={[styles.groupText, { color: t.ink }]}>{`Done ${span}, ${done.length}`}</Text>
          </View>
        )}
        {done.map((x) => (
          <TaskLine key={x.id} task={x} now={now} done onOpen={open} />
        ))}
      </View>
    </Section>
  );
}

/** The period's events; `complete` only when the calendar is live and every month has loaded. */
export function usePeriodEvents(p: Period): { events: CalEvent[]; complete: boolean; note: string | null } {
  const months = monthsCovering(p.start, p.end);
  const { events, status, loadedAt, loaded } = useMonthEvents(months);
  const mine = events.filter((e) => eventDays(e).some((d) => d >= p.start && d <= p.end));
  return { events: mine, complete: status === 'live' && loaded, note: statusNote(status, loadedAt) };
}

export function PeriodEvents({ period: p, onOpen }: { period: Period; onOpen: (href: Href) => void }) {
  const t = useTheme();
  const { events, note } = usePeriodEvents(p);
  const settings = useSharedSettings();
  // An event takes its calendar's area colour, as on the Calendar page.
  const colorOf = (e: CalEvent) => calendarAreaColor(areaOfCalendar(settings, e.calendarId)) ?? e.color ?? t.fill;
  const days = p.days.filter((d) => events.some((e) => eventDays(e).includes(d)));
  return (
    <Section title="Events" fill right={<Text style={{ color: t.mute, fontSize: 14 }}>{String(events.length)}</Text>}>
      {note && <Text style={[t.type.small, { color: t.mute }]}>{note}</Text>}
      {!note && days.length === 0 && <Text style={{ color: t.mute, fontSize: 15 }}>No events</Text>}
      {days.map((d) => (
        <View key={d} style={{ gap: 6, marginBottom: 8 }}>
          <Text style={{ color: t.ink, fontWeight: '700', fontSize: 15 }}>{dayHead(d)}</Text>
          {events
            .filter((e) => eventDays(e).includes(d))
            .sort((a, b) => a.start.localeCompare(b.start))
            .map((e) => {
              const c = colorOf(e);
              const time = e.allDay ? 'All day' : `${e.start.slice(11, 16)}${e.end?.length > 10 ? `–${e.end.slice(11, 16)}` : ''}`;
              return (
                <Pressable
                  key={`${e.calendarId}/${e.id}`}
                  accessibilityRole="link"
                  accessibilityLabel={e.title}
                  onPress={() => onOpen(`/event/${encodeURIComponent(e.calendarId)}/${encodeURIComponent(e.id)}` as Href)}
                  style={({ pressed }) => [styles.event, { backgroundColor: tintFill(c, t.dark), borderLeftColor: c }, shrink(pressed)]}
                >
                  <Text numberOfLines={1} style={{ color: t.ink, fontSize: 14, flex: 1 }}>
                    {e.title}
                  </Text>
                  <Text style={{ color: t.ink, fontSize: 12 }}>{time}</Text>
                </Pressable>
              );
            })}
        </View>
      ))}
    </Section>
  );
}

/** One bar per habit: days done of the days started (the month's Overview). */
export interface HabitBar {
  id: string;
  name: string;
  color: string;
  done: number;
  of: number;
}

/** The Overview card: the period's habit ring beside its numbers, then optional habit bars. */
export function Overview({
  period: p,
  percent,
  extra,
  bars,
}: {
  period: Period;
  percent: number | null;
  extra?: string;
  bars?: HabitBar[];
}) {
  const t = useTheme();
  const now = useNow(60_000);
  const { due, done } = periodTasks(useTasks(), p);
  const { events, complete } = usePeriodEvents(p);
  const overdue = due.filter((x) => isOverdue(x, now)).length;
  const kv: [string, string][] = [
    ['Tasks done', String(done.length)],
    ['Open', String(due.length)],
    ...(overdue ? ([['Overdue', String(overdue)]] as [string, string][]) : []),
    ['Events', complete ? String(events.length) : '–'],
  ];
  return (
    <Section title="Overview" fill>
      <View testID="review-overview" style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 20 }}>
        <PercentRing percent={percent} size={110} />
        <View style={{ gap: 6, flexGrow: 1, flexShrink: 1, flexBasis: 100 }}>
          {kv.map(([label, value]) => {
            const c = label === 'Overdue' ? t.danger : undefined;
            return (
              <Text key={label} accessible accessibilityLabel={`${label}: ${value}`} style={{ color: c ?? t.mute, fontSize: 14 }}>
                <Text style={{ fontWeight: '700', fontSize: 19, color: c ?? t.ink }}>{value}</Text>
                {`  ${label.toLowerCase()}`}
              </Text>
            );
          })}
          {extra && <Text style={[t.type.small, { color: t.mute }]}>{extra}</Text>}
        </View>
      </View>
      {bars && bars.length > 0 && (
        <View style={{ gap: 6, marginTop: 12 }}>
          {bars.map((b) => (
            <View key={b.id} accessible role="img" accessibilityLabel={`${b.name}: ${b.done} of ${b.of} days`} style={styles.bar}>
              <Dot color={b.color} />
              <Text numberOfLines={1} style={{ color: t.ink, fontSize: 13, width: 80 }}>
                {b.name}
              </Text>
              <View style={[styles.track, { backgroundColor: t.line }]}>
                <View
                  style={{ width: `${b.of ? (b.done / b.of) * 100 : 0}%`, height: '100%', borderRadius: 4, backgroundColor: b.color }}
                />
              </View>
              <Text style={{ color: t.mute, fontSize: 12, width: 34, textAlign: 'right' }}>{`${b.done}/${b.of}`}</Text>
            </View>
          ))}
        </View>
      )}
    </Section>
  );
}

const styles = StyleSheet.create({
  dot: { width: 8, height: 8, borderRadius: 4 },
  groupHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  groupText: { fontSize: 15, fontWeight: '700' },
  taskLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 38,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 2,
  },
  event: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 34,
    borderRadius: 8,
    borderLeftWidth: STRIP,
    paddingHorizontal: 10,
  },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  track: { flex: 1, height: 8, borderRadius: 4, overflow: 'hidden' },
});
