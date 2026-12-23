// The view of Tasks, remembered on this device; By area until one is chosen. Before By area there were only the
// first two flags, so a Board or List chosen then stays.
import { usePersistentFlag } from '../ui/usePersistentFlag';

export type TaskView = 'area' | 'list' | 'board';

export function useTaskView(): [TaskView, (v: TaskView) => void] {
  const [chosen, setChosen] = usePersistentFlag('tasks.view.chosen');
  const [boardFlag, setBoardFlag] = usePersistentFlag('tasks.view.board');
  const [areaFlag, setAreaFlag] = usePersistentFlag('tasks.view.area');
  return [
    !chosen || areaFlag ? 'area' : boardFlag ? 'board' : 'list',
    (v) => {
      setChosen(true);
      setBoardFlag(v === 'board');
      setAreaFlag(v === 'area');
    },
  ];
}
