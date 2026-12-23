import { Redirect, Stack, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { Platform } from 'react-native';
import { NotePage } from '@/src/notes/NotePage';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { NoteEditor } from '@/src/notes/NoteEditor';
import { NoteAmongNotes } from '@/src/notes/NotesPage';
import { useNoteRecord } from '@/src/notes/useNotes';
import { parseNote } from '@/src/model/note';
import { useSplit } from '@/src/ui/Sheet';
import { useWebAppInsets } from '@/src/ui/webAppInsets';

export default function NoteScreen() {
  const { localId } = useLocalSearchParams<{ localId: string }>();
  const router = useRouter();
  // iPhone: the header is see-through and the screen starts under it; the editor starts below it.
  const headerHeight = useHeaderHeight();
  const extra = useWebAppInsets();
  const split = useSplit();
  // A private note's file holds only scrambled text: it opens in Private, never here.
  const rec = useNoteRecord(localId);
  if (rec?.path.startsWith('private/')) return <Redirect href={`/private/${localId}` as Href} />;
  if (split && rec?.path.startsWith('notes/')) {
    const { collection, section } = parseNote(rec.content).extra;
    const place = typeof collection === 'string' ? { collection, section: typeof section === 'string' ? section : undefined } : undefined;
    return <NoteAmongNotes id={localId} place={place} />;
  }
  return (
    <SafeAreaView
      edges={['left', 'right', 'bottom']}
      style={{ flex: 1, paddingTop: Platform.OS === 'ios' ? headerHeight : 0, paddingBottom: extra.bottom }}
    >
      <Stack.Screen options={{ title: 'Note' }} />
      {/* The shared page width, like every other page (owner, 2026-12-17). */}
      <NotePage>
        <NoteEditor
          localId={localId}
          onLocalIdChange={(id) => router.setParams({ localId: id })}
          onDeleted={() => (router.canGoBack() ? router.back() : router.replace('/notes'))}
          toolbarInHeader
        />
      </NotePage>
    </SafeAreaView>
  );
}
