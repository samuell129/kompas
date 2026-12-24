// Work (spec 8.9; Apple redesign, 24 Dec 2026), laid out like Personal: the next deadline on top, the parts as lines with
// their counts, the folders, and the Overview: the active projects, the open tasks and the next 7 days of the Work calendars.
// No offers, orders or contacts (spec 13).
import type { Href } from 'expo-router';
import { useState } from 'react';
import { monthsCovering, useMonthEvents } from '../calendar/EventsProvider';
import { addDays, dayKey } from '../days/dates';
import { useGoals } from '../goals/GoalsScreen';
import { ProjectRow } from '../projects/ProjectRow';
import { NewProject, useProjects } from '../projects/ProjectsScreen';
import { areaOfCalendar } from '../settings/sharedSettings';
import { useSharedSettings } from '../settings/useSharedSettings';
import { useNewTask } from '../tasks/NewTask';
import { whenLabel } from '../tasks/TaskRow';
import { taskCounts } from '../tasks/task';
import { useTasks } from '../tasks/TasksScreen';
import { Empty } from '../god/godUi';
import { RowGroup } from '../ui/Rows';
import { TextButton } from '../ui/SectionTitle';
import { useNow } from '../ui/useNow';
import { AreaGoals } from './AreaGoals';
import { AreaPage, type Part } from './AreaPage';
import { areaCounts, upcomingEvents } from './areaStats';
import { AreaEvents, AreaTasks } from './hubParts';

const AREA = 'work';
const plural = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

export function WorkScreen({ onOpen }: { onOpen: (href: Href) => void }) {
  const now = useNow(60_000);
  const today = dayKey(now);
  const settings = useSharedSettings();
  const allTasks = useTasks();
  const allProjects = useProjects();
  const goals = useGoals();
  const newTask = useNewTask();
  const [adding, setAdding] = useState(false);
  const { events } = useMonthEvents(monthsCovering(today, addDays(today, 6)));

  const c = areaCounts(AREA, allTasks, allProjects, goals, now);
  const tasks = allTasks.filter((x) => x.area === AREA);
  const week = taskCounts(tasks, now);
  const projects = allProjects
    .filter((p) => p.area === AREA && p.status === 'active')
    .sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999') || a.name.localeCompare(b.name));
  const deadline = projects.find((p) => p.due);
  const meetings = upcomingEvents(events, today, 7, (e) => areaOfCalendar(settings, e.calendarId) === AREA).length;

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
    {
      label: 'Calendar',
      picture: 'CALENDAR.webp',
      value: meetings ? plural(meetings, 'meeting') : 'No events',
      href: `/calendar?area=${AREA}`,
    },
  ];
  const addTask = () => newTask({ area: AREA }, (id) => onOpen(`/task/${id}` as Href));

  return (
    <AreaPage
      area={AREA}
      title="Work"
      facts={`${plural(week.dueThisWeek, 'task')} due this week, ${week.doneThisWeek} done`}
      foldersLast
      onOpen={onOpen}
      hero={{
        picture: 'PROJECTS.webp',
        kicker: 'Next deadline',
        title: deadline?.due ? whenLabel(deadline.due, now) : 'None',
        sub: deadline ? deadline.name : 'No project has a date',
        href: deadline ? `/project/${deadline.id}` : `/projects?area=${AREA}`,
      }}
      parts={parts}
      actions={[
        { label: 'Daily note', onPress: () => onOpen(`/day/${today}` as Href), phone: { in: 'top', icon: ['today', 'calendar'] } },
        { label: 'New task', onPress: addTask, phone: { in: 'new', name: 'Task', icon: ['check_circle', 'checkmark.circle'] } },
      ]}
      overview={
        <>
          {adding && (
            <NewProject
              today={today}
              area={AREA}
              onCancel={() => setAdding(false)}
              onCreated={(id) => {
                setAdding(false);
                onOpen(`/project/${id}` as Href);
              }}
            />
          )}
          <RowGroup title="Projects" foldKey="work.projects" right={<TextButton label="New project" onPress={() => setAdding(true)} />}>
            {projects.length === 0 && <Empty text="No active projects" />}
            {projects.map((p) => (
              <ProjectRow key={p.id} project={p} tasks={allTasks} now={now} onOpen={(id) => onOpen(`/project/${id}` as Href)} />
            ))}
          </RowGroup>
          <AreaTasks area={AREA} tasks={tasks} now={now} onNew={addTask} onOpen={onOpen} />
          {c.goals > 0 && <AreaGoals area={AREA} now={now} onOpen={onOpen} />}
          <AreaEvents area={AREA} today={today} foldKey="work.events" onOpen={onOpen} />
        </>
      }
    />
  );
}
