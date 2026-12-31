// /task/<id>: one task, opened by its frontmatter id.
import { Stack, useLocalSearchParams } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { TaskPage } from '@/src/tasks/TasksPage';
import { useWebAppInsets } from '@/src/ui/webAppInsets';

export default function TaskRoute() {
  const { id, reminder } = useLocalSearchParams<{ id: string; reminder?: string }>();
  const headerHeight = useHeaderHeight();
  const extra = useWebAppInsets();
  return (
    <SafeAreaView
      edges={['left', 'right']}
      style={{ flex: 1, paddingTop: Platform.OS === 'ios' ? headerHeight : 0, paddingBottom: extra.bottom }}
    >
      <Stack.Screen options={{ title: 'Task' }} />
      <TaskPage id={String(id ?? '')} reminder={reminder} />
    </SafeAreaView>
  );
}
