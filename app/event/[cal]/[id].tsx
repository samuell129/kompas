// /event/<calendar>/<id>: one Google event, to view, change or delete.
import { Stack, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { EventScreen } from '@/src/calendar/EventScreen';
import { useWebAppInsets } from '@/src/ui/webAppInsets';

export default function EventRoute() {
  const { cal, id } = useLocalSearchParams<{ cal: string; id: string }>();
  const router = useRouter();
  const headerHeight = useHeaderHeight();
  const extra = useWebAppInsets();
  return (
    <SafeAreaView
      edges={['left', 'right']}
      style={{ flex: 1, paddingTop: Platform.OS === 'ios' ? headerHeight : 0, paddingBottom: extra.bottom }}
    >
      <Stack.Screen options={{ title: 'Event' }} />
      <EventScreen
        calendarId={String(cal ?? '')}
        id={String(id ?? '')}
        onDone={() => (router.canGoBack() ? router.back() : router.navigate('/calendar' as Href))}
      />
    </SafeAreaView>
  );
}
