// /routines: the workout routines (spec 8.12); New routine makes one and opens it.
import { Stack, useRouter, type Href } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { RoutinesScreen } from '@/src/fitness/RoutinesScreen';
import { useWebAppInsets } from '@/src/ui/webAppInsets';

export default function RoutinesRoute() {
  const router = useRouter();
  const headerHeight = useHeaderHeight();
  const extra = useWebAppInsets();
  return (
    <SafeAreaView
      edges={['left', 'right']}
      style={{ flex: 1, paddingTop: Platform.OS === 'ios' ? headerHeight : 0, paddingBottom: extra.bottom }}
    >
      <Stack.Screen options={{ title: 'Routines', headerTitle: '' }} />
      <RoutinesScreen onOpen={(id) => router.push(`/routine/${id}` as Href)} />
    </SafeAreaView>
  );
}
