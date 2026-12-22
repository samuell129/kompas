// /private/<localId>: a private note, in the usual editor, on Private's decrypted copy (src/private).
// While Private is locked the note is not shown at all; every save goes back encrypted.
import { Stack, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { Platform, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NoteEditor } from '@/src/notes/NoteEditor';
import { NotesProvider, useDays, useRecordService, useReviews, useSettings } from '@/src/notes/NotesContext';
import { PrivateBanner, PrivateGate } from '@/src/private/PrivateGate';
import { usePrivateMirror } from '@/src/private/privateSession';
import { GlassCard } from '@/src/ui/glass';
import { PAGE_MAX } from '@/src/ui/pageWidth';
import { useTheme } from '@/src/ui/useTheme';
import { useWebAppInsets } from '@/src/ui/webAppInsets';

export default function PrivateNoteScreen() {
  const { localId } = useLocalSearchParams<{ localId: string }>();
  const router = useRouter();
  const t = useTheme();
  const headerHeight = useHeaderHeight();
  const extra = useWebAppInsets();
  const mirror = usePrivateMirror();
  const settings = useSettings();
  const days = useDays();
  const records = useRecordService();
  const reviews = useReviews();
  return (
    <SafeAreaView
      edges={['left', 'right', 'bottom']}
      style={{ flex: 1, paddingTop: Platform.OS === 'ios' ? headerHeight : 0, paddingBottom: extra.bottom }}
    >
      <Stack.Screen options={{ title: 'Private note' }} />
      <View testID="note-page" style={{ flex: 1, maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center' }}>
        {mirror ? (
          <>
            <View style={{ paddingHorizontal: 16, paddingTop: 8 }}>
              <PrivateBanner />
            </View>
            <NotesProvider
              value={{
                store: mirror.store,
                service: mirror.service,
                index: mirror.index,
                settings,
                days,
                records,
                reviews,
                inPrivate: true,
              }}
            >
              <NoteEditor
                localId={localId}
                onDeleted={() => (router.canGoBack() ? router.back() : router.replace('/personal' as Href))}
                onOpenNote={(id) => router.push(`/private/${id}` as Href)}
                toolbarInHeader
              />
            </NotesProvider>
          </>
        ) : (
          <View style={{ padding: 16 }}>
            <GlassCard style={{ gap: 12 }}>
              <Text style={[t.type.body, { color: t.ink, fontWeight: '600' }]}>Private is locked.</Text>
              <PrivateGate />
            </GlassCard>
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}
