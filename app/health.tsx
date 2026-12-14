// /health: the Health & Fitness hub (spec 8.11), opened from the Collections tile.
import { Stack, useRouter, type Href } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HealthScreen } from '@/src/fitness/HealthScreen';
import { useWebAppInsets } from '@/src/ui/webAppInsets';

export default function HealthRoute() {
  const router = useRouter();
  const headerHeight = useHeaderHeight();
  const extra = useWebAppInsets();
  return (
    <SafeAreaView
      edges={['left', 'right']}
      style={{ flex: 1, paddingTop: Platform.OS === 'ios' ? headerHeight : 0, paddingBottom: extra.bottom }}
    >
      {/* The page draws its own large title; the bar keeps only Back. */}
      <Stack.Screen options={{ title: 'Health & Fitness', headerTitle: '' }} />
      <HealthScreen onOpen={(href: Href) => router.push(href)} />
    </SafeAreaView>
  );
}
