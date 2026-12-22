// Home's first card (A3 Gallery, 22 Dec 2026): today's events with the "now" line, then what is overdue and
// what is for today. The daily note's agenda has the same in groups.
import type { Href } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { TimedRows } from '../calendar/DayPanel';
import { monthsCovering, useMonthEvents } from '../calendar/EventsProvider';
import { dayItems, type DayItem } from '../calendar/layout';
import { dayKey } from '../days/dates';
import { CALENDAR_AREAS, areaOfCalendar } from '../settings/sharedSettings';
import { useSharedSettings } from '../settings/useSharedSettings';
import { TaskRow } from '../tasks/TaskRow';
import { useProjectNames, useTasks } from '../tasks/TasksScreen';
import { agendaGroup, AllDayEvent } from '../today/cards';
import { useTheme } from '../ui/appearance';
import { Card } from '../ui/Card';
import { Pressable } from '../ui/Pressable';
import { shrink } from '../ui/press';
import { useWindowSize } from '../ui/useWindowSize';

/** More tasks than this wait on the Tasks page: a pile of overdue ones must not push the rest of Home away. */
const MOST = 6;

/** Today's events and open tasks, overdue ones first; `empty` when there is neither. */
export function useToday(now: Date) {
  const today = dayKey(now);
  const tasks = useTasks();
  const settings = useSharedSettings();
  const { events } = useMonthEvents(monthsCovering(today, today));
  const areaOf = (id: string) => areaOfCalendar(settings, id);
  const items = dayItems(today, events, [], { tasks: false, events: true, areaOf });
  const overdue = tasks.filter((x) => agendaGroup(x, today, now) === 'overdue');
  const forToday = tasks.filter((x) => ['due', 'planned'].includes(agendaGroup(x, today, now) ?? ''));
  return {
    allDay: items.filter((i) => i.time === null),
    timed: items.filter((i) => i.time !== null),
    overdue,
    forToday,
    areaName: (id: string) => CALENDAR_AREAS.find((a) => a.id === areaOf(id))?.name,
    empty: items.length + overdue.length + forToday.length === 0,
  };
}

export function TodayCard({ now, today, onOpen }: { now: Date; today: ReturnType<typeof useToday>; onOpen: (href: Href) => void }) {
  const t = useTheme();
  const projects = useProjectNames();
  const { allDay, timed, overdue, forToday } = today;
  const tasks = [...overdue, ...forToday];
  const more = tasks.length - MOST;
  const nowAt = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  // Large text on a phone: beside the counts the title had no room, so they go under it.
  const under = useWindowSize().width < 300;
  const counts = (
    <Text style={{ color: t.mute, fontSize: 15 }}>
      {overdue.length > 0 && <Text style={{ color: t.danger }}>{`${overdue.length} overdue, `}</Text>}
      {`${forToday.length} for today`}
    </Text>
  );
  const openEvent = (i: DayItem) => onOpen(`/event/${encodeURIComponent(i.calendarId ?? '')}/${encodeURIComponent(i.id)}` as Href);
  return (
    <Card
      title="Today"
      testID="home-today"
      foldKey="home.today"
      right={under ? undefined : counts}
    >
      <View style={{ gap: t.space.md }}>
        {under && counts}
        {allDay.length > 0 && (
          <View style={{ gap: 4 }}>
            {allDay.map((i) => (
              <AllDayEvent key={`${i.calendarId}/${i.id}`} item={i} onOpen={openEvent} />
            ))}
          </View>
        )}
        {timed.length > 0 && <TimedRows items={timed} now={now} onOpen={openEvent} areaName={today.areaName} nowAt={nowAt} />}
        {tasks.length > 0 && (
          <View>
            {tasks.slice(0, MOST).map((task, i) => (
              <View key={task.id} style={(i > 0 || allDay.length + timed.length > 0) && [styles.line, { borderTopColor: t.line }]}>
                <TaskRow
                  task={task}
                  now={now}
                  projectName={task.project ? projects.get(task.project) : undefined}
                  onOpen={(id) => onOpen(`/task/${id}` as Href)}
                />
              </View>
            ))}
            {more > 0 && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${more} more in Tasks`}
                onPress={() => onOpen('/tasks' as Href)}
                style={({ pressed }) => [styles.line, styles.more, { borderTopColor: t.line }, shrink(pressed)]}
              >
                <Text style={[t.type.body, { color: t.link, fontWeight: '600' }]}>{`${more} more in Tasks`}</Text>
              </Pressable>
            )}
          </View>
        )}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  line: { borderTopWidth: StyleSheet.hairlineWidth },
  more: { minHeight: 44, justifyContent: 'center' },
});
