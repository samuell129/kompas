// File properties (the note menu): where the note is in OneDrive, when it was made and changed, how
// long it is, its tags and links, and whether it has reached OneDrive yet.
import { StyleSheet, Text, View } from 'react-native';
import { Modal } from '../ui/Modal';
import type { FileRecord } from '../model/types';
import { parseNote } from '../model/note';
import { Button } from '../ui/controls';
import { GlassCard } from '../ui/glass';
import { useTheme } from '../ui/useTheme';
import { fullPath, wordCount } from './noteFile';
import type { IndexedNote } from './noteIndex';
import { linkedFrom, linksIn } from './noteLinks';
import { useGrowIn } from '../ui/motion';
import { SECTION_HEADING } from '../ui/heading';

const when = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    : '—';
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

export function NoteProperties({ rec, index, onClose }: { rec: FileRecord; index: IndexedNote[]; onClose: () => void }) {
  const t = useTheme();
  const grow = useGrowIn();
  const p = parseNote(rec.content);
  const bytes = new TextEncoder().encode(rec.content).length;
  const rows: [string, string][] = [
    ['Where', fullPath(rec.path)],
    ['Created', when(p.created)],
    ['Changed', when(p.updated)],
    ['Length', plural(wordCount(p.body), 'word')],
    ['Size', bytes < 1024 ? `${bytes} bytes` : `${(bytes / 1024).toFixed(1)} KB`],
    ['Tags', p.tags.length ? p.tags.map((x) => `#${x}`).join(' ') : 'None'],
    ['Links', `${plural(linksIn(p.body).length, 'link')} out, linked from ${plural(linkedFrom(index, p.id).length, 'note')}`],
    ['OneDrive', rec.dirty ? 'Waiting to upload' : rec.driveItemId ? 'Uploaded' : 'Not uploaded yet'],
  ];
  return (
    <Modal transparent animationType="fade" visible onRequestClose={onClose}>
      <View style={[styles.backdrop, { backgroundColor: 'rgba(0,0,0,0.35)' }]}>
        <GlassCard testID="note-properties" style={[styles.sheet, grow, { gap: t.space.sm }]}>
          <Text {...SECTION_HEADING} style={[t.type.section, { color: t.ink }]}>
            File properties
          </Text>
          {rows.map(([k, v]) => (
            <View key={k} style={styles.row}>
              <Text style={[styles.key, { color: t.mute }]}>{k}</Text>
              <Text selectable style={[styles.value, { color: t.ink }]}>
                {v}
              </Text>
            </View>
          ))}
          <View style={styles.buttons}>
            <Button label="Done" onPress={onClose} />
          </View>
        </GlassCard>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16 },
  sheet: { width: '100%', maxWidth: 480 },
  row: { flexDirection: 'row', gap: 12, alignItems: 'baseline' },
  key: { width: 80, fontSize: 13 },
  value: { flex: 1, fontSize: 14 },
  buttons: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: 6 },
});
