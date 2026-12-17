// /item/<id>: one collection item (a book, recipe, tip, film/series/album, place, tool or note).
import { Stack, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HUB_OF, LAYOUTS } from '@/src/collections/itemLayouts';
import { ItemScreen } from '@/src/collections/ItemScreen';
import { useRecordById } from '@/src/records/useRecords';
import { useWebAppInsets } from '@/src/ui/webAppInsets';

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export default function ItemRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const headerHeight = useHeaderHeight();
  const extra = useWebAppInsets();
  const entry = useRecordById(String(id ?? ''));
  const what = entry ? LAYOUTS[entry.folder]?.what : undefined;
  const hub = (entry && HUB_OF[entry.folder]) || '/';
  return (
    <SafeAreaView
      edges={['left', 'right']}
      style={{ flex: 1, paddingTop: Platform.OS === 'ios' ? headerHeight : 0, paddingBottom: extra.bottom }}
    >
      <Stack.Screen options={{ title: what ? cap(what) : 'Item' }} />
      <ItemScreen id={String(id ?? '')} onBack={() => (router.canGoBack() ? router.back() : router.navigate(hub as Href))} />
    </SafeAreaView>
  );
}
