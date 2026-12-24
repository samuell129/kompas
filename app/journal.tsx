// /journal: the journal archive (spec 8.8): days, weeks and months.
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { isRealDate } from '@/src/days/dates';
import { JournalScreen } from '@/src/areas/JournalScreen';
import { useWebAppInsets } from '@/src/ui/webAppInsets';

export default function JournalRoute() {
  const router = useRouter();
  const { day } = useLocalSearchParams<{ day?: string }>();
  const headerHeight = useHeaderHeight();
  const extra = useWebAppInsets();
  return (
    <SafeAreaView
      edges={['left', 'right']}
      style={{ flex: 1, paddingTop: Platform.OS === 'ios' ? headerHeight : 0, paddingBottom: extra.bottom }}
    >
      <Stack.Screen options={{ title: 'Journal' }} />
      <JournalScreen
        day={day && isRealDate(day) ? day : undefined}
        onDay={(next) => router.setParams({ day: next })}
        onOpen={(href) => router.push(href)}
      />
    </SafeAreaView>
  );
}
