// /goals: the year's goals by quarter (spec 8.15); ?area= opens it filtered to one area.
import { Stack, useLocalSearchParams } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GoalsPage } from '@/src/goals/GoalsPage';
import { useWebAppInsets } from '@/src/ui/webAppInsets';

export default function GoalsRoute() {
  const { area, open } = useLocalSearchParams<{ area?: string; open?: string }>();
  const headerHeight = useHeaderHeight();
  const extra = useWebAppInsets();
  return (
    <SafeAreaView
      edges={['left', 'right']}
      style={{ flex: 1, paddingTop: Platform.OS === 'ios' ? headerHeight : 0, paddingBottom: extra.bottom }}
    >
      <Stack.Screen options={{ title: 'Goals', headerTitle: '' }} />
      <GoalsPage area={area} open={open || undefined} />
    </SafeAreaView>
  );
}
