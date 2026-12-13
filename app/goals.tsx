// /goals: the year's goals by quarter (spec 8.15); ?area= opens it filtered to one area.
import { Stack, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GoalsScreen } from '@/src/goals/GoalsScreen';
import { useWebAppInsets } from '@/src/ui/webAppInsets';

export default function GoalsRoute() {
  const router = useRouter();
  const { area } = useLocalSearchParams<{ area?: string }>();
  const headerHeight = useHeaderHeight();
  const extra = useWebAppInsets();
  return (
    <SafeAreaView
      edges={['left', 'right']}
      style={{ flex: 1, paddingTop: Platform.OS === 'ios' ? headerHeight : 0, paddingBottom: extra.bottom }}
    >
      <Stack.Screen options={{ title: 'Goals' }} />
      <GoalsScreen initialArea={area} onOpenGoal={(id) => router.push(`/goal/${id}` as Href)} />
    </SafeAreaView>
  );
}
