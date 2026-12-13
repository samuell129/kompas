// Pieces the Personal and Work hubs share: an area's tasks grouped by when they're due, its active
// projects with progress, and the next 7 days of its calendars' events.
import type { Href } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { monthsCovering, useMonthEvents } from '../calendar/EventsProvider';
import { statusNote } from '../calendar/CalendarScreen';
import { longDay } from '../calendar/DayPanel';
import { eventDays } from '../calendar/event';
import { addDays, dayKey, parseKey } from '../days/dates';
import { projectProgress, type Project } from '../projects/project';
import { areaOfCalendar } from '../settings/sharedSettings';
import { useSharedSettings } from '../settings/useSharedSettings';
import { TaskRow } from '../tasks/TaskRow';
import { dateOf, listGroup, type ListGroup, type Task } from '../tasks/task';
import { Card } from '../ui/Card';
import { ProgressRing } from '../ui/ProgressRing';
import { useTheme } from '../ui/useTheme';
import { upcomingEvents } from './areaStats';

export function TaskGroups({
  title,
  tasks,
  now,
  groups,
  foldKey,
  onOpen,
}: {
  title: string;
  tasks: Task[];
  now: Date;
  groups: { key: string; title: string; test: (t: Task) => boolean }[];
  foldKey: string;
  onOpen: (href: Href) => void;
}) {
  const t = useTheme();
  const open = (id: string) => onOpen(`/task/${id}` as Href);
  const shown = groups.map((g) => ({ ...g, items: tasks.filter(g.test) })).filter((g) => g.items.length);
  return (
    <Card title={title} foldKey={foldKey}>
      <View style={{ gap: 8 }}>
        {shown.length === 0 && <Text style={[t.type.small, { color: t.mute }]}>Nothing due</Text>}
        {shown.map((g) => (
          <View key={g.key} testID={`group-${g.key}`} style={{ gap: 2 }}>
            <Text style={[t.type.small, { color: g.key === 'overdue' ? t.danger : t.mute, fontWeight: '600' }]}>
              {`${g.title} (${g.items.length})`}
            </Text>
            {g.items.map((x) => (
              <TaskRow key={x.id} task={x} now={now} onOpen={open} />
            ))}
          </View>
        ))}
      </View>
    </Card>
  );
}

/** Open tasks in groups by `listGroup`. */
export const byListGroup = (now: Date, keys: [ListGroup, string][]) =>
  keys.map(([key, title]) => ({ key, title, test: (x: Task) => x.status !== 'done' && listGroup(x, now) === key }));

/** Open tasks due (or planned) after today and within 7 days. */
export const next7 = (now: Date) => {
  const today = dayKey(now);
  const last = addDays(today, 7);
  return (x: Task) => {
    const when = x.due ?? x.planned;
    return x.status !== 'done' && !!when && dateOf(when) > today && dateOf(when) <= last;
  };
};

export function AreaProjects({
  projects,
  tasks,
  foldKey,
  onOpen,
}: {
  projects: Project[];
  tasks: Task[];
  foldKey: string;
  onOpen: (href: Href) => void;
}) {
  const t = useTheme();
  return (
    <Card title="Projects" foldKey={foldKey}>
      <View style={{ gap: 6 }}>
        {projects.length === 0 && <Text style={[t.type.small, { color: t.mute }]}>No active projects</Text>}
        {projects.map((p) => (
          <Pressable
            key={p.id}
            accessibilityRole="button"
            accessibilityLabel={`Open ${p.name}`}
            onPress={() => onOpen(`/project/${p.id}` as Href)}
            style={({ pressed }) => [styles.row, { gap: t.space.md }, pressed && { opacity: 0.6 }]}
          >
            <ProgressRing percent={projectProgress(p, tasks).percent} size={36} stroke={4} />
            <Text numberOfLines={1} style={[t.type.body, { color: t.ink, flex: 1 }]}>
              {p.name}
            </Text>
            {p.due ? <Text style={[t.type.small, { color: t.mute }]}>{`Due ${p.due}`}</Text> : null}
          </Pressable>
        ))}
      </View>
    </Card>
  );
}

export function AreaEvents({
  area,
  today,
  foldKey,
  onOpen,
}: {
  area: string;
  today: string;
  foldKey: string;
  onOpen: (href: Href) => void;
}) {
  const t = useTheme();
  const settings = useSharedSettings();
  const { events, status, loadedAt } = useMonthEvents(monthsCovering(today, addDays(today, 6)));
  const mine = upcomingEvents(events, today, 7, (e) => areaOfCalendar(settings, e.calendarId) === area);
  const note = statusNote(status, loadedAt);
  // Each event once, on its first day in the next 7 (an event that started earlier shows on today).
  const rows = Array.from({ length: 7 }, (_, i) => addDays(today, i))
    .flatMap((d) => mine.filter((e) => eventDays(e).includes(d)).map((e) => ({ e, d })))
    .filter((r, i, all) => all.findIndex((x) => x.e === r.e) === i);
  return (
    <Card
      title="Next 7 days"
      foldKey={foldKey}
      right={rows.length ? <Text style={[t.type.small, { color: t.mute }]}>{String(rows.length)}</Text> : undefined}
    >
      <View testID={`${area}-events`} style={{ gap: 6 }}>
        {note && <Text style={[t.type.small, { color: t.mute }]}>{note}</Text>}
        {!note && rows.length === 0 && <Text style={[t.type.small, { color: t.mute }]}>No events</Text>}
        {rows.slice(0, MAX_EVENTS).map(({ e, d }) => {
          const color = e.color ?? t.fill;
          const day = d === today ? 'today' : parseKey(d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' });
          return (
            <Pressable
              key={`${e.calendarId}/${e.id}`}
              accessibilityRole="link"
              accessibilityLabel={`${e.title}, ${longDay(d)}${e.allDay ? '' : ` ${e.start.slice(11, 16)}`}`}
              onPress={() => onOpen(`/event/${encodeURIComponent(e.calendarId)}/${encodeURIComponent(e.id)}` as Href)}
              style={({ pressed }) => [
                styles.event,
                { backgroundColor: tint(color, t.glass2), borderRadius: t.radii.inner },
                pressed && { opacity: 0.7 },
              ]}
            >
              <View style={[styles.bar, { backgroundColor: color }]} />
              <Text numberOfLines={1} style={[t.type.body, { color: t.ink, flex: 1 }]}>
                {e.title}
              </Text>
              <Text style={[t.type.small, { color: t.mute }]}>{e.allDay ? day : `${day} · ${e.start.slice(11, 16)}`}</Text>
            </Pressable>
          );
        })}
        {rows.length > MAX_EVENTS && (
          <Text
            accessibilityRole="link"
            onPress={() => onOpen(`/calendar?area=${area}` as Href)}
            style={[t.type.body, { color: t.link, fontWeight: '600', marginTop: 4 }]}
          >
            {`+${rows.length - MAX_EVENTS} more in the calendar`}
          </Text>
        )}
      </View>
    </Card>
  );
}

const MAX_EVENTS = 5;

/** The event's colour, faint, as the plugin's row background; a colour that isn't #rrggbb falls back. */
const tint = (color: string, fallback: string) => (/^#[0-9a-f]{6}$/i.test(color) ? `${color}2e` : fallback);

const styles = StyleSheet.create({
  event: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, paddingHorizontal: 12, paddingVertical: 8 },
  bar: { width: 4, alignSelf: 'stretch', borderRadius: 2 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 44 },
});
