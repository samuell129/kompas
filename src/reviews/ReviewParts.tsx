// Pieces the review bodies share: the period's percentage ring, its tasks, its events by day.
import type { Href } from 'expo-router';
import { Text, View } from 'react-native';
import { monthsCovering, useMonthEvents } from '../calendar/EventsProvider';
import { statusNote } from '../calendar/CalendarScreen';
import { longDay } from '../calendar/DayPanel';
import { eventDays, type CalEvent } from '../calendar/event';
import { TaskRow } from '../tasks/TaskRow';
import { useTasks } from '../tasks/TasksScreen';
import { dateOf, isOverdue, type Task } from '../tasks/task';
import { Section } from '../tasks/TaskScreen';
import { ProgressRing } from '../ui/ProgressRing';
import { useNow } from '../ui/useNow';
import { useTheme } from '../ui/useTheme';
import type { Period } from './period';

const inPeriod = (p: Period, when?: string) => when !== undefined && dateOf(when) >= p.start && dateOf(when) <= p.end;

/** Open tasks due in the period, and tasks completed in it. */
export function periodTasks(tasks: Task[], p: Period): { due: Task[]; done: Task[] } {
  return {
    due: tasks.filter((x) => x.status !== 'done' && inPeriod(p, x.due)).sort((a, b) => (a.due ?? '').localeCompare(b.due ?? '')),
    done: tasks
      .filter((x) => x.status === 'done' && inPeriod(p, x.completed))
      .sort((a, b) => (a.completed ?? '').localeCompare(b.completed ?? '')),
  };
}

/** The average habit percent as a ring, or "–" when no day of the period started. */
export function PercentRing({ percent, size = 56 }: { percent: number | null; size?: number }) {
  const t = useTheme();
  if (percent === null) {
    return (
      <View
        accessible
        accessibilityLabel="No day started"
        style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}
      >
        <Text style={[t.type.section, { color: t.mute }]}>–</Text>
      </View>
    );
  }
  return <ProgressRing percent={percent} size={size} stroke={6} />;
}

export function PeriodTasks({ period: p, onOpen }: { period: Period; onOpen: (href: Href) => void }) {
  const t = useTheme();
  const now = useNow(60_000);
  const { due, done } = periodTasks(useTasks(), p);
  const open = (id: string) => onOpen(`/task/${id}` as Href);
  return (
    <Section title="Tasks">
      <View testID="review-tasks" style={{ gap: 6 }}>
        {due.length === 0 && done.length === 0 && <Text style={[t.type.small, { color: t.mute }]}>No tasks due or done</Text>}
        {due.length > 0 && <Text style={[t.type.small, { color: t.mute, fontWeight: '600' }]}>{`Due (${due.length})`}</Text>}
        {due.map((x) => (
          <TaskRow key={x.id} task={x} now={now} onOpen={open} />
        ))}
        {done.length > 0 && <Text style={[t.type.small, { color: t.mute, fontWeight: '600' }]}>{`Done (${done.length})`}</Text>}
        {done.map((x) => (
          <TaskRow key={x.id} task={x} now={now} onOpen={open} />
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
  const days = p.days.filter((d) => events.some((e) => eventDays(e).includes(d)));
  return (
    <Section title="Events">
      {note && <Text style={[t.type.small, { color: t.mute }]}>{note}</Text>}
      {!note && days.length === 0 && <Text style={[t.type.small, { color: t.mute }]}>No events</Text>}
      {days.map((d) => (
        <View key={d} style={{ gap: 2 }}>
          <Text style={[t.type.small, { color: t.mute, fontWeight: '600' }]}>{longDay(d)}</Text>
          {events
            .filter((e) => eventDays(e).includes(d))
            .sort((a, b) => a.start.localeCompare(b.start))
            .map((e) => (
              <Text
                key={`${e.calendarId}/${e.id}`}
                accessibilityRole="link"
                onPress={() => onOpen(`/event/${encodeURIComponent(e.calendarId)}/${encodeURIComponent(e.id)}` as Href)}
                style={[t.type.body, { color: t.ink }]}
              >
                {e.allDay ? e.title : `${e.start.slice(11, 16)} ${e.title}`}
              </Text>
            ))}
        </View>
      ))}
    </Section>
  );
}

/** The plugin's Overview card: the period's habit ring beside its numbers. */
export function Overview({ period: p, percent, extra }: { period: Period; percent: number | null; extra?: string }) {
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
    <Section title="Overview">
      <View testID="review-overview" style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
        <PercentRing percent={percent} size={96} />
        <View style={{ gap: 4, flex: 1 }}>
          {kv.map(([label, value]) => (
            <Text
              key={label}
              accessible
              accessibilityLabel={`${label}: ${value}`}
              style={[t.type.body, { color: label === 'Overdue' ? t.danger : t.ink }]}
            >
              <Text style={{ fontWeight: '700' }}>{value}</Text>
              {` ${label.toLowerCase()}`}
            </Text>
          ))}
          {extra && <Text style={[t.type.small, { color: t.mute }]}>{extra}</Text>}
        </View>
      </View>
    </Section>
  );
}
