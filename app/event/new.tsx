// /event/new?date=YYYY-MM-DD: a new Google event on that day.
import { Stack, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { EventScreen } from '@/src/calendar/EventScreen';
import { useWebAppInsets } from '@/src/ui/webAppInsets';

export default function NewEventRoute() {
  const { date } = useLocalSearchParams<{ date?: string }>();
  const router = useRouter();
  const headerHeight = useHeaderHeight();
  const extra = useWebAppInsets();
  return (
    <SafeAreaView
      edges={['left', 'right']}
      style={{ flex: 1, paddingTop: Platform.OS === 'ios' ? headerHeight : 0, paddingBottom: extra.bottom }}
    >
      <Stack.Screen options={{ title: 'New event' }} />
      <EventScreen
        date={date ? String(date) : undefined}
        onDone={() => (router.canGoBack() ? router.back() : router.navigate('/calendar' as Href))}
      />
    </SafeAreaView>
  );
}
