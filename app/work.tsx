// /work: the Work hub (spec 8.9).
import { Stack, useRouter } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WorkScreen } from '@/src/areas/WorkScreen';
import { useWebAppInsets } from '@/src/ui/webAppInsets';

export default function WorkRoute() {
  const router = useRouter();
  const headerHeight = useHeaderHeight();
  const extra = useWebAppInsets();
  return (
    <SafeAreaView
      edges={['left', 'right']}
      style={{ flex: 1, paddingTop: Platform.OS === 'ios' ? headerHeight : 0, paddingBottom: extra.bottom }}
    >
      {/* The page draws its own large title. */}
      <Stack.Screen options={{ title: 'Work', headerTitle: '' }} />
      <WorkScreen onOpen={(href) => router.push(href)} />
    </SafeAreaView>
  );
}
