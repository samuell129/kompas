// Tasks on a wide PC window: the list, and the open task beside it. The board needs the whole sheet.
import { useRouter, type Href } from 'expo-router';
import { recordHref } from '../records/recordHref';
import { EmptyDetail } from '../ui/EmptyDetail';
import { Split, useSplit } from '../ui/Sheet';
import { TaskScreen } from './TaskScreen';
import { TasksScreen } from './TasksScreen';
import { useTaskView } from './useTaskView';

function OneTask({
  id,
  reminder,
  onBack,
  onOpenTask,
}: {
  id: string;
  reminder?: string;
  onBack: () => void;
  onOpenTask: (id: string) => void;
}) {
  const router = useRouter();
  return (
    <TaskScreen
      key={id}
      id={id}
      reminder={reminder}
      onBack={onBack}
      onOpenTask={onOpenTask}
      onOpenRecord={(e) => router.push(recordHref(e))}
      onOpenEvent={(cal, eventId) => router.push(`/event/${encodeURIComponent(cal)}/${encodeURIComponent(eventId)}` as Href)}
    />
  );
}

/** `/tasks`: the open task is in the address (`open`), so a reload keeps it. */
export function TasksPage({ area, open }: { area?: string; open?: string }) {
  const router = useRouter();
  const split = useSplit();
  const view = useTaskView();
  if (!split || view[0] === 'board')
    return <TasksScreen initialArea={area} view={view} onOpenTask={(id) => router.push(`/task/${id}` as Href)} />;
  const show = (id: string) => router.setParams({ open: id });
  return (
    <Split
      selected={open}
      list={<TasksScreen initialArea={area} view={view} onOpenTask={show} />}
      detail={open ? <OneTask id={open} onBack={() => show('')} onOpenTask={show} /> : <EmptyDetail text="Choose a task from the list." />}
    />
  );
}

/** `/task/<id>`: opened from another page. */
export function TaskPage({ id, reminder }: { id: string; reminder?: string }) {
  const router = useRouter();
  const split = useSplit();
  const view = useTaskView();
  const back = () => (router.canGoBack() ? router.back() : router.navigate('/tasks' as Href));
  if (!split) return <OneTask id={id} reminder={reminder} onBack={back} onOpenTask={(x) => router.push(`/task/${x}` as Href)} />;
  const show = (x: string) => router.setParams({ id: x, reminder: undefined });
  const list: ReturnType<typeof useTaskView> = [view[0] === 'board' ? 'area' : view[0], view[1]];
  return (
    <Split
      selected={id}
      list={<TasksScreen view={list} onOpenTask={show} />}
      detail={<OneTask id={id} reminder={reminder} onBack={back} onOpenTask={show} />}
    />
  );
}
