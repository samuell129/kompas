// /day/<YYYY-MM-DD>: the Today screen for that day. A missing, malformed or impossible date (2026-13-45) shows today.
import { Stack, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { dayKey, isRealDate } from '@/src/days/dates';
import { TodayScreen } from '@/src/today/TodayScreen';
import { useWebAppInsets } from '@/src/ui/webAppInsets';

export default function DayRoute() {
  const { date } = useLocalSearchParams<{ date: string }>();
  const router = useRouter();
  const headerHeight = useHeaderHeight();
  const extra = useWebAppInsets();
  const key = date && isRealDate(date) ? date : dayKey(new Date());
  return (
    <SafeAreaView
      edges={['left', 'right']}
      style={{ flex: 1, paddingTop: Platform.OS === 'ios' ? headerHeight : 0, paddingBottom: extra.bottom }}
    >
      {/* The page draws its own large title; the bar keeps only Back. */}
      <Stack.Screen options={{ title: 'Day', headerTitle: '' }} />
      <TodayScreen
        dateKey={key}
        onGo={(next) => router.setParams({ date: next })}
        onJournal={() => router.push('/journal')}
        onNewEvent={() => router.push(`/event/new?date=${key}` as Href)}
        onOpenTask={(id) => router.push(`/task/${id}` as Href)}
        onOpenEvent={(cal, id) => router.push(`/event/${encodeURIComponent(cal)}/${encodeURIComponent(id)}` as Href)}
      />
    </SafeAreaView>
  );
}
