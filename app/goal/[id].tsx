// /goal/<id>: one goal, opened by its frontmatter id.
import { Stack, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GoalScreen } from '@/src/goals/GoalScreen';
import { useWebAppInsets } from '@/src/ui/webAppInsets';

export default function GoalRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const headerHeight = useHeaderHeight();
  const extra = useWebAppInsets();
  return (
    <SafeAreaView
      edges={['left', 'right']}
      style={{ flex: 1, paddingTop: Platform.OS === 'ios' ? headerHeight : 0, paddingBottom: extra.bottom }}
    >
      <Stack.Screen options={{ title: 'Goal' }} />
      <GoalScreen
        id={String(id ?? '')}
        onBack={() => (router.canGoBack() ? router.back() : router.navigate('/goals' as Href))}
        onOpenTask={(taskId) => router.push(`/task/${taskId}` as Href)}
        onOpenProject={(projectId) => router.push(`/project/${projectId}` as Href)}
      />
    </SafeAreaView>
  );
}
