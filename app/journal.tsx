// /journal: the journal archive (spec 8.8): days, weeks and months.
import { Stack, useRouter } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { JournalScreen } from '@/src/areas/JournalScreen';
import { useWebAppInsets } from '@/src/ui/webAppInsets';

export default function JournalRoute() {
  const router = useRouter();
  const headerHeight = useHeaderHeight();
  const extra = useWebAppInsets();
  return (
    <SafeAreaView
      edges={['left', 'right']}
      style={{ flex: 1, paddingTop: Platform.OS === 'ios' ? headerHeight : 0, paddingBottom: extra.bottom }}
    >
      <Stack.Screen options={{ title: 'Journal' }} />
      <JournalScreen onOpen={(href) => router.push(href)} />
    </SafeAreaView>
  );
}
