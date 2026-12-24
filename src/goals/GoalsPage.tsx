// Goals on a wide PC window: the list, and the open goal beside it (Apple redesign, 24 Dec 2026).
import { useRouter, type Href } from 'expo-router';
import { EmptyDetail } from '../ui/EmptyDetail';
import { Split, useSplit } from '../ui/Sheet';
import { GoalScreen } from './GoalScreen';
import { GoalsScreen } from './GoalsScreen';

function OneGoal({ id, onBack }: { id: string; onBack: () => void }) {
  const router = useRouter();
  return (
    <GoalScreen
      key={id}
      id={id}
      onBack={onBack}
      onOpenTask={(taskId) => router.push(`/task/${taskId}` as Href)}
      onOpenProject={(projectId) => router.push(`/project/${projectId}` as Href)}
    />
  );
}

/** `/goals`: the open goal is in the address (`open`), so a reload keeps it. */
export function GoalsPage({ area, open }: { area?: string; open?: string }) {
  const router = useRouter();
  const split = useSplit();
  if (!split) return <GoalsScreen initialArea={area} onOpenGoal={(id) => router.push(`/goal/${id}` as Href)} />;
  const show = (id: string) => router.setParams({ open: id });
  return (
    <Split
      selected={open}
      list={<GoalsScreen initialArea={area} onOpenGoal={show} />}
      detail={open ? <OneGoal id={open} onBack={() => show('')} /> : <EmptyDetail text="Choose a goal from the list." />}
    />
  );
}

/** `/goal/<id>`: opened from another page. */
export function GoalPage({ id }: { id: string }) {
  const router = useRouter();
  const split = useSplit();
  const back = () => (router.canGoBack() ? router.back() : router.navigate('/goals' as Href));
  const one = <OneGoal id={id} onBack={back} />;
  if (!split) return one;
  return <Split selected={id} list={<GoalsScreen onOpenGoal={(x) => router.setParams({ id: x })} />} detail={one} />;
}
