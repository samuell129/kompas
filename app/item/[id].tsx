// /item/<id>: one collection item (a book, recipe, tip, film/series/album, place, tool or note). On a wide PC window it
// stands beside its collection's list.
import { Stack, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BooksScreen } from '@/src/collections/BooksScreen';
import { EntertainmentScreen } from '@/src/collections/EntertainmentScreen';
import { FoodScreen } from '@/src/collections/FoodScreen';
import { InterestingScreen } from '@/src/collections/InterestingScreen';
import { ENT_LISTS, HUB_OF, LAYOUTS } from '@/src/collections/itemLayouts';
import { ToolsScreen } from '@/src/collections/ToolsScreen';
import { TravelScreen } from '@/src/collections/TravelScreen';
import { ItemScreen } from '@/src/collections/ItemScreen';
import { useRecordById } from '@/src/records/useRecords';
import { useBeside } from '@/src/ui/useBeside';
import { useWebAppInsets } from '@/src/ui/webAppInsets';

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const PAGES = {
  '/books': BooksScreen,
  '/food': FoodScreen,
  '/entertainment': EntertainmentScreen,
  '/travel': TravelScreen,
  '/tools': ToolsScreen,
  '/interesting': InterestingScreen,
};

export default function ItemRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const headerHeight = useHeaderHeight();
  const extra = useWebAppInsets();
  const entry = useRecordById(String(id ?? ''));
  const what = entry ? LAYOUTS[entry.folder]?.what : undefined;
  const hub = (entry ? HUB_OF[entry.folder] : ENT_LISTS.includes(id) ? '/entertainment' : undefined) ?? '/';
  const beside = useBeside('/item/', 'id', hub);
  const Page = beside.split ? PAGES[hub as keyof typeof PAGES] : undefined;
  return (
    <SafeAreaView
      edges={['left', 'right']}
      style={{ flex: 1, paddingTop: Platform.OS === 'ios' ? headerHeight : 0, paddingBottom: extra.bottom }}
    >
      <Stack.Screen options={{ title: what ? cap(what) : 'Item' }} />
      {Page ? (
        <Page open={id} onOpen={beside.onOpen} onClose={beside.onClose} />
      ) : (
        <ItemScreen id={String(id ?? '')} onBack={() => (router.canGoBack() ? router.back() : router.navigate(hub as Href))} />
      )}
    </SafeAreaView>
  );
}
