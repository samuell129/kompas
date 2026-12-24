// Projects on a wide PC window: the list, and the open project beside it (Apple redesign, 24 Dec 2026).
import { useRouter, type Href } from 'expo-router';
import { recordHref } from '../records/recordHref';
import { EmptyDetail } from '../ui/EmptyDetail';
import { Split, useSplit } from '../ui/Sheet';
import { ProjectScreen } from './ProjectScreen';
import { ProjectsScreen } from './ProjectsScreen';

function OneProject({ id, onBack }: { id: string; onBack: () => void }) {
  const router = useRouter();
  return (
    <ProjectScreen
      key={id}
      id={id}
      onBack={onBack}
      onOpenTask={(taskId) => router.push(`/task/${taskId}` as Href)}
      onOpenRecord={(e) => router.push(recordHref(e))}
    />
  );
}

/** `/projects`: the open project is in the address (`open`), so a reload keeps it. */
export function ProjectsPage({ area, open }: { area?: string; open?: string }) {
  const router = useRouter();
  const split = useSplit();
  if (!split) return <ProjectsScreen initialArea={area} onOpenProject={(id) => router.push(`/project/${id}` as Href)} />;
  const show = (id: string) => router.setParams({ open: id });
  return (
    <Split
      selected={open}
      list={<ProjectsScreen initialArea={area} onOpenProject={show} />}
      detail={open ? <OneProject id={open} onBack={() => show('')} /> : <EmptyDetail text="Choose a project from the list." />}
    />
  );
}

/** `/project/<id>`: opened from another page. */
export function ProjectPage({ id }: { id: string }) {
  const router = useRouter();
  const split = useSplit();
  const back = () => (router.canGoBack() ? router.back() : router.navigate('/projects' as Href));
  const one = <OneProject id={id} onBack={back} />;
  if (!split) return one;
  return <Split selected={id} list={<ProjectsScreen onOpenProject={(x) => router.setParams({ id: x })} />} detail={one} />;
}
