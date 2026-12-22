// /template/<localId>: one note template, in the notes' own editor (stage 13).
import { Stack, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { Platform, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NoteEditor, type EditorPage } from '@/src/notes/NoteEditor';
import { PAGE_MAX } from '@/src/ui/pageWidth';
import { useTheme } from '@/src/ui/useTheme';
import { useWebAppInsets } from '@/src/ui/webAppInsets';

function Head() {
  const t = useTheme();
  return (
    <Text style={[t.type.small, { color: t.mute, paddingHorizontal: 16, paddingTop: 10 }]}>
      The first line is the template’s name. A new note gets it with the day added.
    </Text>
  );
}
const PAGE: EditorPage = { what: 'template', head: () => <Head /> };

export default function TemplateScreen() {
  const { localId } = useLocalSearchParams<{ localId: string }>();
  const router = useRouter();
  const headerHeight = useHeaderHeight();
  const extra = useWebAppInsets();
  return (
    <SafeAreaView
      edges={['left', 'right', 'bottom']}
      style={{ flex: 1, paddingTop: Platform.OS === 'ios' ? headerHeight : 0, paddingBottom: extra.bottom }}
    >
      <Stack.Screen options={{ title: 'Template' }} />
      <View testID="note-page" style={{ flex: 1, maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center' }}>
        <NoteEditor
          localId={localId}
          onLocalIdChange={(id) => router.replace(`/note/${id}` as Href)}
          onDeleted={() => (router.canGoBack() ? router.back() : router.replace('/settings'))}
          toolbarInHeader
          page={PAGE}
        />
      </View>
    </SafeAreaView>
  );
}
