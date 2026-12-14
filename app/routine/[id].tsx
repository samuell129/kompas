// /routine/<id>: one workout routine, opened by its frontmatter id.
import { Stack, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { RoutineScreen } from '@/src/fitness/RoutineScreen';
import { useWebAppInsets } from '@/src/ui/webAppInsets';

export default function RoutineRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const headerHeight = useHeaderHeight();
  const extra = useWebAppInsets();
  return (
    <SafeAreaView
      edges={['left', 'right']}
      style={{ flex: 1, paddingTop: Platform.OS === 'ios' ? headerHeight : 0, paddingBottom: extra.bottom }}
    >
      <Stack.Screen options={{ title: 'Routine' }} />
      <RoutineScreen
        id={String(id ?? '')}
        onBack={() => (router.canGoBack() ? router.back() : router.navigate('/routines' as Href))}
        onStarted={() => router.push('/workout' as Href)}
      />
    </SafeAreaView>
  );
}
