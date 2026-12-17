// /god-item/<id>: one God record (a verse, study, reflection, song, setlist, lesson or KD event).
import { Stack, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GodItemScreen, SCHEMAS } from '@/src/god/GodItemScreen';
import { useRecordById } from '@/src/records/useRecords';
import { useWebAppInsets } from '@/src/ui/webAppInsets';

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export default function GodItemRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const headerHeight = useHeaderHeight();
  const extra = useWebAppInsets();
  const entry = useRecordById(String(id ?? ''));
  const what = entry ? SCHEMAS[entry.folder]?.what : undefined;
  return (
    <SafeAreaView
      edges={['left', 'right']}
      style={{ flex: 1, paddingTop: Platform.OS === 'ios' ? headerHeight : 0, paddingBottom: extra.bottom }}
    >
      <Stack.Screen options={{ title: what ? cap(what) : 'God' }} />
      <GodItemScreen
        id={String(id ?? '')}
        onBack={() => (router.canGoBack() ? router.back() : router.navigate('/god' as Href))}
        onOpen={(href: Href) => router.push(href)}
      />
    </SafeAreaView>
  );
}
