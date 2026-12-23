// Notes on a wide PC window: the list, and the open note beside it. The open note is in the address, so a reload keeps it.
import { useRouter, type Href } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { EmptyDetail } from '../ui/EmptyDetail';
import { Split, useSplit } from '../ui/Sheet';
import { NoteEditor } from './NoteEditor';
import { NotesList, type NotePlaceFilter } from './NotesList';

function Detail({ id, onChange }: { id?: string; onChange: (id: string) => void }) {
  if (!id) return <EmptyDetail text="Choose a note from the list." />;
  return (
    <View testID="note-paper" style={styles.paper}>
      <NoteEditor localId={id} onLocalIdChange={onChange} onDeleted={() => onChange('')} onOpenNote={onChange} />
    </View>
  );
}

/** `/notes`. */
export function NotesPage({ place, open }: { place?: NotePlaceFilter; open?: string }) {
  const router = useRouter();
  const split = useSplit();
  const show = (id: string) => (split ? router.setParams({ open: id }) : router.push(`/note/${id}` as Href));
  const list = <NotesList place={place} onOpen={show} onAll={() => router.setParams({ collection: '', section: '' })} />;
  return split ? <Split selected={open} list={list} detail={<Detail id={open} onChange={show} />} /> : list;
}

/** `/note/<id>` on a wide window: opened from another page, among the notes of its own place. */
export function NoteAmongNotes({ id, place }: { id: string; place?: NotePlaceFilter }) {
  const router = useRouter();
  const show = (next: string) => {
    if (next) router.setParams({ localId: next });
    else if (router.canGoBack()) router.back();
    else router.replace('/notes');
  };
  return <Split selected={id} list={<NotesList place={place} onOpen={show} />} detail={<Detail id={id} onChange={show} />} />;
}

const styles = StyleSheet.create({
  // The first line starts under the ⋯ button's row; a line of text stays short enough to read.
  paper: {
    flex: 1,
    paddingTop: 44,
    paddingHorizontal: 32,
    maxWidth: 'var(--kompas-column, 824px)' as never,
    width: '100%',
    alignSelf: 'center',
  },
});
