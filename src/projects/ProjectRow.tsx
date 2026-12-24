// A project as a line: its ring, its name, what is late, when it is due and how many tasks are done.
import { dayKey } from '../days/dates';
import { calendarAreaColor } from '../settings/sharedSettings';
import { whenLabel } from '../tasks/TaskRow';
import { isOverdue, type Task } from '../tasks/task';
import { ProgressRing } from '../ui/ProgressRing';
import { NavRow } from '../ui/Rows';
import { projectProgress, tasksOf, type Project } from './project';

export function ProjectRow({
  project: p,
  tasks,
  now,
  onOpen,
}: {
  project: Project;
  tasks: Task[];
  now: Date;
  onOpen: (id: string) => void;
}) {
  const progress = projectProgress(p, tasks);
  const overdue = tasksOf(p, tasks).filter((x) => isOverdue(x, now)).length;
  const late = p.status !== 'done' && !!p.due && p.due < dayKey(now);
  const done = !progress.total
    ? 'no tasks yet'
    : progress.done === progress.total
      ? 'all tasks done'
      : `${progress.done} of ${progress.total} tasks`;
  const due = p.due ? `${late ? 'due' : 'Due'} ${whenLabel(p.due, now)}` : null;
  const red = [overdue > 0 && `${overdue} overdue`, late && due].filter(Boolean).join(', ');
  const status = p.status === 'on hold' ? 'On hold' : p.status === 'done' ? 'Done' : null;
  const sub = [status, !late && due, done].filter(Boolean).join(', ');
  return (
    <NavRow
      id={p.id}
      left={<ProgressRing percent={progress.percent} size={40} stroke={4} color={calendarAreaColor(p.area)} bare />}
      title={p.name}
      subWarn={red || undefined}
      sub={sub}
      label={`Open ${p.name}`}
      onPress={() => onOpen(p.id)}
    />
  );
}
