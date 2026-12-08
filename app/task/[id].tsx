// /task/<id>: one task, opened by its frontmatter id.
import { Stack, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { recordHref } from '@/src/records/recordHref';
import { TaskScreen } from '@/src/tasks/TaskScreen';
import { useWebAppInsets } from '@/src/ui/webAppInsets';

export default function TaskRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const headerHeight = useHeaderHeight();
  const extra = useWebAppInsets();
  return (
    <SafeAreaView
      edges={['left', 'right']}
      style={{ flex: 1, paddingTop: Platform.OS === 'ios' ? headerHeight : 0, paddingBottom: extra.bottom }}
    >
      <Stack.Screen options={{ title: 'Task' }} />
      <TaskScreen
        id={String(id ?? '')}
        onBack={() => (router.canGoBack() ? router.back() : router.navigate('/tasks' as Href))}
        onOpenTask={(taskId) => router.push(`/task/${taskId}` as Href)}
        onOpenRecord={(e) => router.push(recordHref(e))}
        onOpenEvent={(cal, eventId) => router.push(`/event/${encodeURIComponent(cal)}/${encodeURIComponent(eventId)}` as Href)}
      />
    </SafeAreaView>
  );
}
