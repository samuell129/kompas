// /travel: Travel (spec 8.17): regions, the drawn map, want to go. /travel?region=ŠUMAVA is one region.
import { Stack, useLocalSearchParams } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { regionName } from '@/src/collections/collectionsModel';
import { TravelScreen } from '@/src/collections/TravelScreen';
import { useBeside } from '@/src/ui/useBeside';
import { useWebAppInsets } from '@/src/ui/webAppInsets';

export default function Route() {
  const { region, open } = useLocalSearchParams<{ region?: string; open?: string }>();
  const { onOpen, onClose } = useBeside('/item/');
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
      <TravelScreen key={r ?? ''} region={r} open={open || undefined} onOpen={onOpen} onClose={onClose} />
    </SafeAreaView>
  );
}
