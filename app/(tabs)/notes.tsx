import { useLocalSearchParams } from 'expo-router';
import { NotesPage } from '@/src/notes/NotesPage';
import { TabScreen } from '@/src/ui/TabScreen';

const word = (x: unknown) => (typeof x === 'string' && x ? x : undefined);

export default function NotesScreen() {
  // Opened from a collection's section (Health & Fitness): only its notes, and New note is filed there.
  const params = useLocalSearchParams<{ collection?: string; section?: string; open?: string }>();
  const collection = word(params.collection);
  return (
    <TabScreen title="Notes" header={null} back>
      <NotesPage place={collection ? { collection, section: word(params.section) } : undefined} open={word(params.open)} />
    </TabScreen>
  );
}
