// The one sign for high priority: an orange "!" before the title (owner, 23 Dec 2026). Red means overdue.
import { Text } from 'react-native';
import type { Task } from './task';
import { useTheme } from '../ui/appearance';
import { readable } from '../ui/readable';
import type { Theme } from '../ui/theme';

/** Goes inside the title's Text, so a long title wraps with it. */
export function HighSign({ task }: { task: Pick<Task, 'priority' | 'status'> }) {
  const t = useTheme();
  if (task.priority !== 'high' || task.status === 'done') return null;
  return (
    <Text accessibilityLabel="High priority" style={{ color: readable('#FF9500', t.dark), fontWeight: '800' }}>
      {'!\u00a0'}
    </Text>
  );
}

/** The tick circle: red only when overdue. */
export const tickColor = (overdue: boolean, t: Pick<Theme, 'danger' | 'fill'>) => (overdue ? t.danger : t.fill);
