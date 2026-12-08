import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { NoteEditor } from '@/src/notes/NoteEditor';
import { useWebAppInsets } from '@/src/ui/webAppInsets';

export default function NoteScreen() {
  const { localId } = useLocalSearchParams<{ localId: string }>();
  const router = useRouter();
  // iPhone: the header is see-through and the screen starts under it; the editor starts below it.
  const headerHeight = useHeaderHeight();
  const extra = useWebAppInsets();
  return (
    <SafeAreaView
      edges={['left', 'right', 'bottom']}
      style={{ flex: 1, paddingTop: Platform.OS === 'ios' ? headerHeight : 0, paddingBottom: extra.bottom }}>
      <Stack.Screen options={{ title: 'Note' }} />
      <NoteEditor
        localId={localId}
        onLocalIdChange={(id) => router.setParams({ localId: id })}
        onDeleted={() => (router.canGoBack() ? router.back() : router.replace('/notes'))}
        toolbarInHeader
      />
    </SafeAreaView>
  );
}
