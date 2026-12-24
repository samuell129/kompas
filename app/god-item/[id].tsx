// /god-item/<id>: one God record (a verse, study, reflection, song, setlist, lesson or KD event).
import { Stack, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GodItemScreen, SCHEMAS } from '@/src/god/GodItemScreen';
import { GOD_FOLDERS } from '@/src/god/godModel';
import { WorshipScreen } from '@/src/god/WorshipScreen';
import { useRecordById } from '@/src/records/useRecords';
import { useBeside } from '@/src/ui/useBeside';
import { useWebAppInsets } from '@/src/ui/webAppInsets';

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export default function GodItemRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const headerHeight = useHeaderHeight();
  const extra = useWebAppInsets();
  const entry = useRecordById(String(id ?? ''));
  const beside = useBeside('/god-item/', 'id', '/worship');
  // A song or setlist opened from another page stands among the others.
  const worship = beside.split && (entry?.folder === GOD_FOLDERS.songs || entry?.folder === GOD_FOLDERS.setlists);
  const what = entry ? SCHEMAS[entry.folder]?.what : undefined;
  return (
    <SafeAreaView
      edges={['left', 'right']}
      style={{ flex: 1, paddingTop: Platform.OS === 'ios' ? headerHeight : 0, paddingBottom: extra.bottom }}
    >
      <Stack.Screen options={{ title: what ? cap(what) : 'God' }} />
      {worship ? (
        <WorshipScreen open={id} onOpen={beside.onOpen} onClose={beside.onClose} />
      ) : (
        <GodItemScreen
          id={String(id ?? '')}
          onBack={() => (router.canGoBack() ? router.back() : router.navigate('/god' as Href))}
          onOpen={(href: Href) => router.push(href)}
        />
      )}
    </SafeAreaView>
  );
}
