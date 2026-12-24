// /goal/<id>: one goal, opened by its frontmatter id.
import { Stack, useLocalSearchParams } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GoalPage } from '@/src/goals/GoalsPage';
import { useWebAppInsets } from '@/src/ui/webAppInsets';

export default function GoalRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const headerHeight = useHeaderHeight();
  const extra = useWebAppInsets();
  return (
    <SafeAreaView
      edges={['left', 'right']}
      style={{ flex: 1, paddingTop: Platform.OS === 'ios' ? headerHeight : 0, paddingBottom: extra.bottom }}
    >
      <Stack.Screen options={{ title: 'Goal' }} />
      <GoalPage id={String(id ?? '')} />
    </SafeAreaView>
  );
}
