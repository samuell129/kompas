// /tasks: every task, grouped by when it is due, plus the Quick tasks and To buy lists.
import { Stack, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { TasksScreen } from '@/src/tasks/TasksScreen';
import { useWebAppInsets } from '@/src/ui/webAppInsets';

export default function TasksRoute() {
  const router = useRouter();
  const { area } = useLocalSearchParams<{ area?: string }>();
  const headerHeight = useHeaderHeight();
  const extra = useWebAppInsets();
  return (
    <SafeAreaView
      edges={['left', 'right']}
      style={{ flex: 1, paddingTop: Platform.OS === 'ios' ? headerHeight : 0, paddingBottom: extra.bottom }}
    >
      {/* The page draws its own large title. */}
      <Stack.Screen options={{ title: 'Tasks', headerTitle: '' }} />
      <TasksScreen initialArea={area} onOpenTask={(id) => router.push(`/task/${id}` as Href)} />
    </SafeAreaView>
  );
}
