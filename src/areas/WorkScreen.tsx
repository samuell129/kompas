// Work (spec 8.9; owner's draft docs/mockups/work.png, 2026-12-14), laid out like Personal: the
// picture, title and line; tiles Open tasks, Overdue, Active projects, Goals <year>; Due this week,
// Next deadline, Meetings this week and Done this week; tiles to the Work parts; then Projects (with
// what's next) beside Goals, and the Work tasks beside the next 7 days of Work calendars.
// No offers, orders or contacts (spec 13).
import type { Href } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { monthsCovering, useMonthEvents } from '../calendar/EventsProvider';
import { addDays, dayKey, parseKey } from '../days/dates';
import { useGoals } from '../goals/GoalsScreen';
import { nextUp } from '../projects/project';
import { useProjects } from '../projects/ProjectsScreen';
import { areaOfCalendar, calendarAreaColor } from '../settings/sharedSettings';
import { useSharedSettings } from '../settings/useSharedSettings';
import { useNewTask } from '../tasks/NewTask';
import { isOverdue, taskCounts } from '../tasks/task';
import { DoneIcon, OpenIcon, OverdueIcon, ProjectIcon } from '../tasks/taskIcons';
import { StatTile, useTasks } from '../tasks/TasksScreen';
import { CardGrid, Span } from '../ui/CardGrid';
import { useNow } from '../ui/useNow';
import { useTheme } from '../ui/useTheme';
import { AreaGoals } from './AreaGoals';
import { areaCounts, upcomingEvents } from './areaStats';
import { AreaEvents, AreaProjects, byListGroup, TaskGroups } from './hubParts';
import { AreaHeader, PartTiles, QuickTiles, type Part, type Quick } from './hubTiles';
import { PAGE_MAX } from '@/src/ui/pageWidth';

const AREA = 'work';
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const shortDay = (d: string) => parseKey(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

export function WorkScreen({ onOpen }: { onOpen: (href: Href) => void }) {
  const t = useTheme();
  const now = useNow(60_000);
  const today = dayKey(now);
  const year = now.getFullYear();
  const settings = useSharedSettings();
  const allTasks = useTasks();
  const allProjects = useProjects();
  const goals = useGoals();
  const newTask = useNewTask();
  const { events } = useMonthEvents(monthsCovering(today, addDays(today, 6)));

  const c = areaCounts(AREA, allTasks, allProjects, goals, now);
  const tasks = allTasks.filter((x) => x.area === AREA);
  const week = taskCounts(tasks, now);
  const projects = allProjects
    .filter((p) => p.area === AREA && p.status === 'active')
    .sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999') || a.name.localeCompare(b.name));
  const deadline = projects.find((p) => p.due);
  const meetings = upcomingEvents(events, today, 7, (e) => areaOfCalendar(settings, e.calendarId) === AREA).length;
  // The next 3 open tasks across the Work projects: overdue first, then by date.
  const next = projects
    .flatMap((p) => nextUp(p, allTasks, now))
    .sort(
      (a, b) =>
        Number(isOverdue(b, now)) - Number(isOverdue(a, now)) ||
        (a.due ?? a.planned ?? '~').localeCompare(b.due ?? b.planned ?? '~') ||
        a.title.localeCompare(b.title),
    )
    .slice(0, 3);

  const quick: Quick[] = [
    { label: 'Due this week', value: plural(week.dueThisWeek, 'task'), href: `/tasks?area=${AREA}` },
    deadline
      ? { label: 'Next deadline', value: `${deadline.name} · ${shortDay(deadline.due ?? '')}`, href: `/project/${deadline.id}` }
      : { label: 'Next deadline', value: 'None', href: `/projects?area=${AREA}` },
    { label: 'Next 7 days', value: plural(meetings, 'meeting'), href: `/calendar?area=${AREA}` },
    { label: 'Done this week', value: plural(week.doneThisWeek, 'task'), href: `/tasks?area=${AREA}` },
  ];
  const parts: Part[] = [
    {
      label: 'Tasks',
      icon: '✅',
      picture: 'TO-DO.webp',
      sub: `${c.openTasks} open${c.overdue ? ` · ${c.overdue} overdue` : ''}`,
      href: `/tasks?area=${AREA}`,
    },
    { label: 'Projects', icon: '📁', picture: 'PROJECTS.webp', sub: `${c.projects} active`, href: `/projects?area=${AREA}` },
    { label: 'Goals', icon: '🎯', picture: 'GOALS.webp', sub: `${c.goals} active in ${year}`, href: `/goals?area=${AREA}` },
    { label: 'Calendar', icon: '📅', picture: 'CALENDAR.webp', sub: `${plural(meetings, 'event')} this week`, href: `/calendar?area=${AREA}` },
  ];

  return (
    <ScrollView contentContainerStyle={[styles.content, { gap: t.space.md }]} keyboardShouldPersistTaps="handled">
      <AreaHeader
        picture="WORK.webp"
        title="Work"
        sub={`${plural(c.goals, 'goal')} · ${plural(c.openTasks, 'open task')} · ${plural(c.projects, 'project')}`}
        buttons={[
          { label: 'Today', onPress: () => onOpen(`/day/${today}` as Href) },
          { label: 'Home', onPress: () => onOpen('/' as Href) },
        ]}
      />

      <View style={[styles.wrap, { gap: t.space.sm }]}>
        <StatTile label="Open tasks" value={c.openTasks} icon={OpenIcon} color="#0A84FF" />
        <StatTile label="Overdue" value={c.overdue} icon={OverdueIcon} color="#FF3B30" />
        <StatTile label="Active projects" value={c.projects} icon={ProjectIcon} color="#AF52DE" />
        <StatTile label={`Goals ${year}`} value={c.goals} icon={DoneIcon} color="#0A84FF" />
      </View>

      <QuickTiles tiles={quick} onOpen={onOpen} />

      <PartTiles parts={parts} onOpen={onOpen} />

      <CardGrid>
        <Span s={7}>
          <AreaProjects
            projects={projects}
            tasks={allTasks}
            foldKey="work.projects"
            onOpen={onOpen}
            allHref={`/projects?area=${AREA}`}
            color={calendarAreaColor(AREA)}
            next={next}
            fill
          />
        </Span>
        <Span s={5}>
          <AreaGoals area={AREA} now={now} onOpen={onOpen} />
        </Span>
        <Span s={6}>
          <TaskGroups
            title="Tasks"
            foldKey="work.tasks"
            tasks={tasks}
            now={now}
            onOpen={onOpen}
            fill
            max={5}
            moreHref={`/tasks?area=${AREA}`}
            onNew={() => newTask({ area: AREA }, (id) => onOpen(`/task/${id}` as Href))}
            groups={byListGroup(now, [
              ['overdue', 'Overdue'],
              ['today', 'Today'],
              ['week', 'This week'],
              ['later', 'Later'],
              ['nodate', 'No date'],
            ])}
          />
        </Span>
        <Span s={6}>
          <AreaEvents area={AREA} today={today} foldKey="work.events" onOpen={onOpen} fill />
        </Span>
      </CardGrid>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 120, maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
});
