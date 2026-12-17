// /travel: Travel (spec 8.17): regions, the drawn map, want to go. /travel?region=ŠUMAVA is one region.
import { Stack, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { regionName } from '@/src/collections/collectionsModel';
import { TravelScreen } from '@/src/collections/TravelScreen';
import { useWebAppInsets } from '@/src/ui/webAppInsets';

export default function Route() {
  const { region } = useLocalSearchParams<{ region?: string }>();
  const router = useRouter();
  const headerHeight = useHeaderHeight();
  const extra = useWebAppInsets();
  const r = typeof region === 'string' && region ? region : undefined;
  return (
    <SafeAreaView
      edges={['left', 'right']}
      style={{ flex: 1, paddingTop: Platform.OS === 'ios' ? headerHeight : 0, paddingBottom: extra.bottom }}
    >
      {/* The page draws its own large title; the bar keeps only Back. */}
      <Stack.Screen options={{ title: r ? regionName(r) : 'Travel', headerTitle: '' }} />
      <TravelScreen key={r ?? ''} region={r} onOpen={(href: Href) => router.push(href)} />
    </SafeAreaView>
  );
}
