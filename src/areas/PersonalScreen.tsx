// Personal (spec 8.8; Apple redesign, 24 Dec 2026): today's daily note on top, the parts as lines with their counts, the
// folders, and the Overview: this year's goals, the next 7 days and the longer notes (week, month, quarter).
import type { Href } from 'expo-router';
import { monthsCovering, useMonthEvents } from '../calendar/EventsProvider';
import { useIndex } from '../data/useIndex';
import { addDays, dayKey } from '../days/dates';
import { dayScore } from '../days/dayFields';
import { daysByKey } from '../days/habitStats';
import { useGoals } from '../goals/GoalsScreen';
import { useProjects } from '../projects/ProjectsScreen';
import { periodOf } from '../reviews/period';
import { areaOfCalendar } from '../settings/sharedSettings';
import { useSharedSettings } from '../settings/useSharedSettings';
import { useNewTask } from '../tasks/NewTask';
import { listGroup } from '../tasks/task';
import { useTasks } from '../tasks/TasksScreen';
import { NavRow, RowGroup } from '../ui/Rows';
import { emitShortcut } from '../ui/shortcuts';
import { useNow } from '../ui/useNow';
import { AreaGoals } from './AreaGoals';
import { AreaPage, type Part } from './AreaPage';
import { areaCounts, dayStreak, upcomingEvents } from './areaStats';
import { AreaEvents } from './hubParts';

const AREA = 'personal';
/** Calendars shown on Personal: its own and Family's (owner, 2026-12-14: the family calendar is personal life). */
const EVENT_AREAS: string[] = [AREA, 'family'];
const plural = (n: number, one: string, none = `0 ${one}s`) => (n ? `${n} ${n === 1 ? one : `${one}s`}` : none);

export function PersonalScreen({ onOpen }: { onOpen: (href: Href) => void }) {
  const now = useNow(60_000);
  const today = dayKey(now);
  const byKey = daysByKey(useIndex((ix) => ix.inFolder('days')));
  const tasks = useTasks();
  const projects = useProjects();
  const goals = useGoals();
  const newTask = useNewTask();
  const settings = useSharedSettings();
  const { events } = useMonthEvents(monthsCovering(today, addDays(today, 6)));

  const c = areaCounts(AREA, tasks, projects, goals, now);
  const dueToday = tasks.filter((x) => x.area === AREA && x.status !== 'done' && listGroup(x, now) === 'today').length;
  const habits = dayScore(byKey.get(today) ?? null, settings.habits, today);
  const weekEvents = upcomingEvents(events, today, 7, (e) => EVENT_AREAS.includes(areaOfCalendar(settings, e.calendarId) ?? '')).length;
  const [week, month, quarter] = (['week', 'month', 'quarter'] as const).map((kind) => periodOf(kind, today));

  const parts: Part[] = [
    {
      label: 'Tasks',
      picture: 'TO-DO.webp',
      value: String(c.openTasks),
      warn: c.overdue ? `${c.overdue} overdue` : undefined,
      href: `/tasks?area=${AREA}`,
    },
    { label: 'Projects', picture: 'PROJECTS.webp', value: String(c.projects), href: `/projects?area=${AREA}` },
    { label: 'Goals', picture: 'GOALS.webp', value: c.goals ? String(c.goals) : 'None yet', href: `/goals?area=${AREA}` },
    { label: 'Journal', picture: 'JOURNAL.webp', value: plural(dayStreak(byKey, today), 'day', 'No streak yet'), href: '/journal' },
    { label: 'Habits', picture: 'HABITS.webp', value: `${habits.done} of ${habits.total}`, href: '/habits' },
    { label: 'Calendar', picture: 'CALENDAR.webp', value: plural(weekEvents, 'event', 'No events'), href: `/calendar?area=${AREA}` },
  ];
  const openReview = (key: string) => () => onOpen(`/review/${key}` as Href);

  return (
    <AreaPage
      area={AREA}
      title="Personal"
      onOpen={onOpen}
      hero={{
        picture: 'JOURNAL.webp',
        kicker: 'Daily note',
        title: now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', ''),
        sub: `${habits.done} of ${habits.total} habits, ${dueToday ? `${plural(dueToday, 'task')} today` : 'no tasks today'}`,
        href: `/day/${today}`,
      }}
      parts={parts}
      actions={[
        { label: 'Search', onPress: () => emitShortcut('search'), phone: { in: 'top', icon: ['search', 'magnifyingglass'] } },
        { label: 'This week', onPress: openReview(week.key), phone: { in: 'menu', icon: ['view_week', 'calendar'] } },
        { label: 'This month', onPress: openReview(month.key), phone: { in: 'menu', icon: ['calendar_month', 'calendar'] } },
        { label: 'This quarter', onPress: openReview(quarter.key), phone: { in: 'menu', icon: ['date_range', 'calendar'] } },
        {
          label: 'New task',
          onPress: () => newTask({ area: AREA }, (id) => onOpen(`/task/${id}` as Href)),
          phone: { in: 'new', name: 'Task', icon: ['check_circle', 'checkmark.circle'] },
        },
      ]}
      overview={
        <>
          <AreaGoals area={AREA} now={now} onOpen={onOpen} />
          <AreaEvents area={AREA} alsoAreas={['family']} today={today} foldKey="personal.events" onOpen={onOpen} />
          <RowGroup title="Longer notes">
            <NavRow title="Week" value={week.label.split(', ')[0]} onPress={openReview(week.key)} />
            <NavRow title="Month" value={month.label} onPress={openReview(month.key)} />
            <NavRow title="Quarter" value={quarter.label} onPress={openReview(quarter.key)} />
          </RowGroup>
        </>
      }
    />
  );
}
