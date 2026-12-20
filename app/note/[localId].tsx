import { Redirect, Stack, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { Platform, View } from 'react-native';
import { PAGE_MAX } from '@/src/ui/pageWidth';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { NoteEditor } from '@/src/notes/NoteEditor';
import { useNoteRecord } from '@/src/notes/useNotes';
import { useWebAppInsets } from '@/src/ui/webAppInsets';

export default function NoteScreen() {
  const { localId } = useLocalSearchParams<{ localId: string }>();
  const router = useRouter();
  // iPhone: the header is see-through and the screen starts under it; the editor starts below it.
  const headerHeight = useHeaderHeight();
  const extra = useWebAppInsets();
  // A private note's file holds only scrambled text: it opens in Private, never here.
  const rec = useNoteRecord(localId);
  if (rec?.path.startsWith('private/')) return <Redirect href={`/private/${localId}` as Href} />;
  return (
    <SafeAreaView
      edges={['left', 'right', 'bottom']}
      style={{ flex: 1, paddingTop: Platform.OS === 'ios' ? headerHeight : 0, paddingBottom: extra.bottom }}
    >
      <Stack.Screen options={{ title: 'Note' }} />
      {/* The shared page width, like every other page (owner, 2026-12-17). */}
      <View testID="note-page" style={{ flex: 1, maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center' }}>
        <NoteEditor
          localId={localId}
          onLocalIdChange={(id) => router.setParams({ localId: id })}
          onDeleted={() => (router.canGoBack() ? router.back() : router.replace('/notes'))}
          toolbarInHeader
        />
      </View>
    </SafeAreaView>
  );
}
