// Pieces the Personal and Work pages share: an area's open tasks and the next 7 days of its calendars' events.
import type { Href } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { statusNote } from '../calendar/CalendarScreen';
import { longDay } from '../calendar/DayPanel';
import { eventDays, type CalEvent } from '../calendar/event';
import { monthsCovering, useMonthEvents } from '../calendar/EventsProvider';
import { addDays, parseKey } from '../days/dates';
import { areaOfCalendar, calendarAreaColor } from '../settings/sharedSettings';
import { useSharedSettings } from '../settings/useSharedSettings';
import { TaskListRow } from '../tasks/TaskCard';
import { useProjectNames } from '../tasks/TasksScreen';
import { isOverdue, type Task } from '../tasks/task';
import { Pressable } from '../ui/Pressable';
import { rowPress } from '../ui/press';
import { RowGroup } from '../ui/Rows';
import { TextButton } from '../ui/SectionTitle';
import { useTheme } from '../ui/useTheme';
import { upcomingEvents } from './areaStats';

/** Open tasks, the late ones first, then by day. */
export function nextTasks(tasks: Task[], now: Date): Task[] {
  const when = (x: Task) => x.due ?? x.planned ?? '~';
  return tasks
    .filter((x) => x.status !== 'done')
    .sort(
      (a, b) =>
        Number(isOverdue(b, now)) - Number(isOverdue(a, now)) || when(a).localeCompare(when(b)) || a.title.localeCompare(b.title, 'cs'),
    );
}

/** An area's open tasks; past `max` a link to all of them. */
export function AreaTasks({
  area,
  tasks,
  now,
  max = MAX_TASKS,
  onNew,
  onOpen,
}: {
  area: string;
  tasks: Task[];
  now: Date;
  max?: number;
  onNew: () => void;
  onOpen: (href: Href) => void;
}) {
  const t = useTheme();
  const projects = useProjectNames();
  const open = nextTasks(tasks, now);
  return (
    <RowGroup title="Tasks" foldKey={`${area}.tasks`} testID={`${area}-tasks`} right={<TextButton label="New task" onPress={onNew} />}>
      {open.length === 0 && <Text style={[styles.empty, { color: t.mute }]}>No open tasks</Text>}
      {open.slice(0, max).map((x) => (
        <TaskListRow
          key={x.id}
          task={x}
          projectName={x.project ? projects.get(x.project) : undefined}
          now={now}
          wide={false}
          noArea
          noLine
          onOpen={(id) => onOpen(`/task/${id}` as Href)}
        />
      ))}
      {open.length > max && <TextButton label={`+${open.length - max} more`} onPress={() => onOpen(`/tasks?area=${area}` as Href)} />}
    </RowGroup>
  );
}

export function AreaEvents({
  area,
  today,
  foldKey,
  onOpen,
  alsoAreas = [],
}: {
  area: string;
  /** More calendar areas shown with this one (Personal also shows Family). */
  alsoAreas?: string[];
  today: string;
  foldKey: string;
  onOpen: (href: Href) => void;
}) {
  const t = useTheme();
  const settings = useSharedSettings();
  const { events, status, loadedAt } = useMonthEvents(monthsCovering(today, addDays(today, 6)));
  const areas = [area, ...alsoAreas];
  const areaOf = (e: CalEvent) => areaOfCalendar(settings, e.calendarId);
  const mine = upcomingEvents(events, today, 7, (e) => areas.includes(areaOf(e) ?? ''));
  const note = statusNote(status, loadedAt);
  // Each event once, on its first day in the next 7 (an event that started earlier shows on today).
  const rows = Array.from({ length: 7 }, (_, i) => addDays(today, i))
    .flatMap((d) => mine.filter((e) => eventDays(e).includes(d)).map((e) => ({ e, d })))
    .filter((r, i, all) => all.findIndex((x) => x.e === r.e) === i);
  return (
    <RowGroup
      title="Next 7 days"
      foldKey={foldKey}
      testID={`${area}-events`}
      right={<TextButton label="New event" onPress={() => onOpen(`/event/new?date=${today}` as Href)} />}
    >
      {note && <Text style={[styles.empty, { color: t.mute }]}>{note}</Text>}
      {!note && rows.length === 0 && <Text style={[styles.empty, { color: t.mute }]}>No events</Text>}
      {rows.slice(0, MAX_EVENTS).map(({ e, d }) => (
        <EventRow
          key={`${e.calendarId}/${e.id}`}
          e={e}
          d={d}
          color={calendarAreaColor(areaOf(e)) ?? e.color ?? t.fill}
          day={d === today ? 'today' : parseKey(d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' })}
          onOpen={onOpen}
        />
      ))}
      {rows.length > MAX_EVENTS && (
        <TextButton label={`+${rows.length - MAX_EVENTS} more in the calendar`} onPress={() => onOpen(`/calendar?area=${area}` as Href)} />
      )}
    </RowGroup>
  );
}

/** One upcoming event: a bar in its colour, the title, and the day (and time) on the right. Shared by the hubs,
 * God and Health & Fitness. */
export function EventRow({
  e,
  d,
  color,
  day,
  onOpen,
}: {
  e: CalEvent;
  d: string;
  /** The event's area colour, as on the Calendar page (owner, 2026-12-14). */
  color: string;
  day: string;
  onOpen: (href: Href) => void;
}) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${e.title}, ${longDay(d)}${e.allDay ? '' : ` ${e.start.slice(11, 16)}`}`}
      onPress={() => onOpen(`/event/${encodeURIComponent(e.calendarId)}/${encodeURIComponent(e.id)}` as Href)}
      style={({ pressed }) => [styles.event, rowPress(pressed)]}
    >
      <View style={[styles.bar, { backgroundColor: color }]} />
      <Text numberOfLines={2} style={[t.type.body, { color: t.ink, flex: 1 }]}>
        {e.title}
      </Text>
      <Text style={[t.type.small, { color: t.mute }]}>{e.allDay ? day : `${day}, ${e.start.slice(11, 16)}`}</Text>
    </Pressable>
  );
}

export const MAX_EVENTS = 5;
const MAX_TASKS = 8;

const styles = StyleSheet.create({
  event: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 46, paddingVertical: 8 },
  bar: { width: 4, alignSelf: 'stretch', borderRadius: 4 },
  empty: { fontSize: 16, paddingVertical: 12 },
});
