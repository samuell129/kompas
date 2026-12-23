// "Only this one, or all?" when a repeating task is swiped away in the list. The task's own page asks the same
// in place; here there is no page, so it is a dialog.
import { StyleSheet, Text, View } from 'react-native';
import { Modal } from '../ui/Modal';
import { dayKey } from '../days/dates';
import { useNotesStore } from '../notes/NotesContext';
import { useRecordById, useRecords } from '../records/useRecords';
import { Button } from '../ui/controls';
import { GlassCard } from '../ui/glass';
import { SECTION_HEADING } from '../ui/heading';
import { useGrowIn } from '../ui/motion';
import { useTheme } from '../ui/useTheme';
import { nextDate } from './repeating';
import { nextLabel, removeTask, skipOnce } from './tickTask';

export function DeleteRepeating({ id, now, onClose }: { id: string; now: Date; onClose: () => void }) {
  const t = useTheme();
  const grow = useGrowIn();
  const records = useRecords();
  const store = useNotesStore();
  const entry = useRecordById(id);
  if (!entry) return null; // deleted on another device meanwhile
  const next = nextDate(entry.fields, dayKey(now));
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <GlassCard style={[styles.card, grow, { gap: t.space.sm }]}>
          <Text {...SECTION_HEADING} style={[t.type.section, { color: t.ink }]}>
            This task repeats
          </Text>
          <Text numberOfLines={2} style={[t.type.body, { color: t.mute }]}>
            {String(entry.fields.title ?? '')}
          </Text>
          {next && (
            <Button
              label={`Only this one, next is ${nextLabel(next, now)}`}
              variant="secondary"
              onPress={() => {
                onClose();
                void skipOnce(records, id, entry.fields, now);
              }}
            />
          )}
          <Button
            label="Delete and stop repeating"
            variant="danger"
            onPress={() => {
              onClose();
              void removeTask(records, store, id);
            }}
          />
          <Button label="Cancel" variant="secondary" onPress={onClose} />
        </GlassCard>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: { width: '100%', maxWidth: 380 },
});
