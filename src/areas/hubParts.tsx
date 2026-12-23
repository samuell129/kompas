// Pieces the Personal and Work hubs share: an area's tasks grouped by when they're due, its active
// projects with progress, and the next 7 days of its calendars' events.
import type { Href } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../ui/Pressable';
import { useWindowSize } from '../ui/useWindowSize';
import { monthsCovering, useMonthEvents } from '../calendar/EventsProvider';
import { statusNote } from '../calendar/CalendarScreen';
import { longDay } from '../calendar/DayPanel';
import { eventDays, type CalEvent } from '../calendar/event';
import { addDays, dayKey, parseKey } from '../days/dates';
import { projectProgress, type Project } from '../projects/project';
import { areaOfCalendar, calendarAreaColor } from '../settings/sharedSettings';
import { useSharedSettings } from '../settings/useSharedSettings';
import { useRecords } from '../records/useRecords';
import { HighSign } from '../tasks/HighSign';
import { whenLabel } from '../tasks/TaskRow';
import { dateOf, isOverdue, listGroup, type ListGroup, type Task } from '../tasks/task';
import { TaskTick } from '../ui/FilterChip';
import { Card } from '../ui/Card';
import { tapSlop } from '../ui/tapSlop';
import { useTheme } from '../ui/useTheme';
import { upcomingEvents } from './areaStats';
import { tickTask } from '../tasks/tickTask';
import { rowPress, shrink } from '../ui/press';

/** An area's tasks in groups (owner's mockup 2026-12-14): a dot and "Overdue, 12" over plain rows
 * with the tick on the left and the date on the right; with `max`, the rest is "+N more". */
export function TaskGroups({
  title,
  tasks,
  now,
  groups,
  foldKey,
  onOpen,
  max,
  moreHref,
  onNew,
  fill,
}: {
  title: string;
  tasks: Task[];
  now: Date;
  groups: { key: string; title: string; test: (t: Task) => boolean }[];
  foldKey: string;
  onOpen: (href: Href) => void;
  max?: number;
  /** Where "+N more" leads. */
  moreHref?: string;
  onNew?: () => void;
  fill?: boolean;
}) {
  const t = useTheme();
  const records = useRecords();
  const open = (id: string) => onOpen(`/task/${id}` as Href);
  const shown = groups.map((g) => ({ ...g, items: tasks.filter(g.test) })).filter((g) => g.items.length);
  const total = shown.reduce((n, g) => n + g.items.length, 0);
  const openCount = tasks.filter((x) => x.status !== 'done').length;
  // Each group keeps as many rows as `max` still allows after the groups above it.
  const limited = shown.map((g, i) => {
    const before = shown.slice(0, i).reduce((n, x) => n + x.items.length, 0);
    return { ...g, rows: g.items.slice(0, Math.max(0, (max ?? Infinity) - before)) };
  });
  const toggle = (x: Task) => tickTask(records, x, now);
  return (
    <Card
      title={title}
      foldKey={foldKey}
      style={fill && { flex: 1 }}
      right={
        <View style={[styles.row, { minHeight: 0, gap: 14 }]}>
          <Text style={{ color: t.mute, fontSize: 14 }}>{`${openCount} open`}</Text>
          {onNew && (
            <Pressable accessibilityRole="button" accessibilityLabel="New task" onPress={onNew} hitSlop={6}>
              <Text style={{ color: t.link, fontSize: 15, fontWeight: '600' }}>+ Task</Text>
            </Pressable>
          )}
        </View>
      }
    >
      <View style={{ gap: 10 }}>
        {shown.length === 0 && <Text style={[t.type.small, { color: t.mute }]}>Nothing due</Text>}
        {limited.map((g) => {
          if (!g.rows.length) return null;
          const items = g.rows;
          return (
            <View key={g.key} testID={`group-${g.key}`}>
              <View style={[styles.row, { minHeight: 30, gap: 8 }]}>
                <View style={[styles.dot, { backgroundColor: GROUP_COLORS[g.key] ?? t.mute }]} />
                <Text style={{ color: t.ink, fontSize: 15, fontWeight: '700' }}>{`${g.title} (${g.items.length})`}</Text>
              </View>
              {items.map((x, i) => {
                const overdue = isOverdue(x, now);
                const when = x.due ?? x.planned;
                return (
                  <View
                    key={x.id}
                    style={[
                      styles.row,
                      { gap: 10, minHeight: 40 },
                      i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.line },
                    ]}
                  >
                    <Pressable
                      accessibilityRole="checkbox"
                      accessibilityLabel={x.title}
                      accessibilityState={{ checked: x.status === 'done' }}
                      hitSlop={6}
                      onPress={() => toggle(x)}
                    >
                      <TaskTick done={x.status === 'done'} color={overdue ? t.danger : t.fill} />
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Open ${x.title}`}
                      hitSlop={tapSlop(23)}
                      onPress={() => open(x.id)}
                      style={({ pressed }) => [{ flex: 1, minWidth: 0 }, shrink(pressed)]}
                    >
                      <Text numberOfLines={1} style={[t.type.body, { color: t.ink }]}>
                        <HighSign task={x} />
                        {x.title}
                      </Text>
                    </Pressable>
                    {when ? (
                      <Text style={{ color: overdue ? t.danger : t.mute, fontSize: 12, fontWeight: overdue ? '600' : '400' }}>
                        {whenLabel(when, now)}
                      </Text>
                    ) : null}
                  </View>
                );
              })}
            </View>
          );
        })}
        {max !== undefined && total > max && (
          <Text
            accessibilityRole="link"
            onPress={() => moreHref && onOpen(moreHref as Href)}
            style={{ color: t.link, fontWeight: '600', fontSize: 14 }}
          >
            {`+${total - max} more`}
          </Text>
        )}
      </View>
    </Card>
  );
}

const GROUP_COLORS: Record<string, string> = { overdue: '#FF3B30', today: '#0A84FF', next7: '#FF9500', week: '#FF9500' };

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

/** An area's active projects (owner's mockup 2026-12-14): the name, a thin bar and done/total tasks. */
export function AreaProjects({
  projects,
  tasks,
  foldKey,
  onOpen,
  allHref,
  fill,
  color = '#30B0C7',
  next,
}: {
  projects: Project[];
  /** The progress bars' colour (the area's). */
  color?: string;
  /** "Next up": the open tasks to do next across these projects. */
  next?: Task[];
  tasks: Task[];
  foldKey: string;
  onOpen: (href: Href) => void;
  /** Where "See all" leads. */
  allHref?: string;
  fill?: boolean;
}) {
  const t = useTheme();
  const phone = useWindowSize().width < 600; // a phone: the date goes under the name
  return (
    <Card
      title="Projects"
      foldKey={foldKey}
      style={fill && { flex: 1 }}
      right={
        <View style={[styles.row, { minHeight: 0, gap: 14 }]}>
          <Text style={{ color: t.mute, fontSize: 14 }}>{String(projects.length)}</Text>
          {allHref && (
            <Pressable accessibilityRole="link" onPress={() => onOpen(allHref as Href)} hitSlop={6}>
              <Text style={{ color: t.link, fontSize: 15, fontWeight: '600' }}>See all</Text>
            </Pressable>
          )}
        </View>
      }
    >
      <View>
        {projects.length === 0 && <Text style={[t.type.small, { color: t.mute }]}>No active projects</Text>}
        {projects.map((p) => {
          const pr = projectProgress(p, tasks);
          return (
            <Pressable
              key={p.id}
              accessibilityRole="button"
              accessibilityLabel={`Open ${p.name}`}
              onPress={() => onOpen(`/project/${p.id}` as Href)}
              style={({ pressed }) => [
                styles.row,
                { gap: t.space.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.line },
                rowPress(pressed),
              ]}
            >
              <View
                style={
                  phone
                    ? { flex: 1, minWidth: 0, paddingVertical: 6 }
                    : { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: t.space.md }
                }
              >
                <Text numberOfLines={1} style={[t.type.body, { color: t.ink }, !phone && { flex: 1 }]}>
                  {p.name}
                </Text>
                {p.due ? <Text style={[t.type.small, { color: t.mute }]}>{`Due ${shortDay(p.due)}`}</Text> : null}
              </View>
              <View accessible accessibilityLabel={`${pr.percent} % done`} style={[styles.track, { backgroundColor: t.line }]}>
                <View style={{ width: `${pr.percent}%`, height: '100%', backgroundColor: color, borderRadius: 3 }} />
              </View>
              <Text style={{ color: t.mute, fontSize: 12, width: 34, textAlign: 'right' }}>{`${pr.done}/${pr.total}`}</Text>
            </Pressable>
          );
        })}
        {next && next.length > 0 && (
          <Text style={{ color: t.mute, fontSize: 14, marginTop: 12 }}>
            {'Next up'}
            {next.map((x) => (
              <Text key={x.id} accessibilityRole="link" onPress={() => onOpen(`/task/${x.id}` as Href)} style={{ color: t.ink }}>
                {`, ${x.title}`}
              </Text>
            ))}
          </Text>
        )}
      </View>
    </Card>
  );
}

export function AreaEvents({
  area,
  today,
  foldKey,
  onOpen,
  fill,
  alsoAreas = [],
}: {
  area: string;
  /** More calendar areas shown with this one (Personal also shows Family). */
  alsoAreas?: string[];
  today: string;
  foldKey: string;
  onOpen: (href: Href) => void;
  fill?: boolean;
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
    <Card
      title="Next 7 days"
      foldKey={foldKey}
      style={fill && { flex: 1 }}
      right={rows.length ? <Text style={[t.type.small, { color: t.mute }]}>{String(rows.length)}</Text> : undefined}
    >
      <View testID={`${area}-events`} style={{ gap: 6 }}>
        {note && <Text style={[t.type.small, { color: t.mute }]}>{note}</Text>}
        {!note && rows.length === 0 && <Text style={[t.type.small, { color: t.mute }]}>No events</Text>}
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

/** One upcoming event as in the calendar plugin: a faint row in the event's colour with a bar on the
 * left, the title, and the day (and time) on the right. Shared by the hubs and Health & Fitness. */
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
      style={({ pressed }) => [styles.event, { backgroundColor: tint(color, t.glass2), borderRadius: t.radii.inner }, shrink(pressed)]}
    >
      <View style={[styles.bar, { backgroundColor: color }]} />
      <Text numberOfLines={1} style={[t.type.body, { color: t.ink, flex: 1 }]}>
        {e.title}
      </Text>
      <Text style={[t.type.small, { color: t.mute }]}>{e.allDay ? day : `${day}, ${e.start.slice(11, 16)}`}</Text>
    </Pressable>
  );
}

export const MAX_EVENTS = 5;
/** "18 Dec", with the year when it isn't this one. */
const shortDay = (d: string) =>
  parseKey(d).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    ...(d.slice(0, 4) !== String(new Date().getFullYear()) ? { year: 'numeric' } : {}),
  });

/** The event's colour, faint, as the plugin's row background; a colour that isn't #rrggbb falls back. */
const tint = (color: string, fallback: string) => (/^#[0-9a-f]{6}$/i.test(color) ? `${color}2e` : fallback);

const styles = StyleSheet.create({
  event: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, paddingHorizontal: 12, paddingVertical: 8 },
  bar: { width: 4, alignSelf: 'stretch', borderRadius: 2 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 40 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  track: { width: 70, height: 6, borderRadius: 3, overflow: 'hidden' },
});
