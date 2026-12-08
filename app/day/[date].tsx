// /day/<YYYY-MM-DD>: the Today screen for that day. A missing or malformed date shows today.
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { dayKey } from '@/src/days/dates';
import { TodayScreen } from '@/src/today/TodayScreen';
import { useWebAppInsets } from '@/src/ui/webAppInsets';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export default function DayRoute() {
  const { date } = useLocalSearchParams<{ date: string }>();
  const router = useRouter();
  const headerHeight = useHeaderHeight();
  const extra = useWebAppInsets();
  const key = date && DATE.test(date) ? date : dayKey(new Date());
  return (
    <SafeAreaView
      edges={['left', 'right']}
      style={{ flex: 1, paddingTop: Platform.OS === 'ios' ? headerHeight : 0, paddingBottom: extra.bottom }}>
      <Stack.Screen options={{ title: 'Day' }} />
      <TodayScreen dateKey={key} onGo={(next) => router.setParams({ date: next })} />
    </SafeAreaView>
  );
}
