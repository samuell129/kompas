import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NoteEditor } from '@/src/notes/NoteEditor';

export default function NoteScreen() {
  const { localId } = useLocalSearchParams<{ localId: string }>();
  const router = useRouter();
  return (
    <SafeAreaView edges={['left', 'right', 'bottom']} style={{ flex: 1 }}>
      <Stack.Screen options={{ title: 'Note' }} />
      <NoteEditor
        localId={localId}
        onLocalIdChange={(id) => router.setParams({ localId: id })}
        onDeleted={() => (router.canGoBack() ? router.back() : router.replace('/notes'))}
      />
    </SafeAreaView>
  );
}
