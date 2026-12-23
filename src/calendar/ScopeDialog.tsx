// "This event or all events?" for a repeating event (spec 8.10). An in-app dialog: the browser's
// confirm() has only two buttons.
import { StyleSheet, Text, View } from 'react-native';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/controls';
import { GlassCard } from '../ui/glass';
import { useTheme } from '../ui/useTheme';
import { useGrowIn } from '../ui/motion';
import { SECTION_HEADING } from '../ui/heading';

export type Scope = 'this' | 'all';

export function ScopeDialog({
  visible,
  action,
  onPick,
  onCancel,
}: {
  visible: boolean;
  action: 'change' | 'delete';
  onPick: (scope: Scope) => void;
  onCancel: () => void;
}) {
  const t = useTheme();
  const grow = useGrowIn();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <GlassCard style={[styles.card, grow, { gap: t.space.sm }]}>
          <Text {...SECTION_HEADING} style={[t.type.section, { color: t.ink }]}>
            {action === 'change' ? 'Change a repeating event' : 'Delete a repeating event'}
          </Text>
          <Text style={{ color: t.mute }}>
            {action === 'change'
              ? 'Change only this event, or every event in the series?'
              : 'Delete only this event, or every event in the series?'}
          </Text>
          <Button label="This event" variant={action === 'delete' ? 'danger' : 'primary'} onPress={() => onPick('this')} />
          <Button label="All events" variant={action === 'delete' ? 'danger' : 'secondary'} onPress={() => onPick('all')} />
          <Button label="Cancel" variant="secondary" onPress={onCancel} />
        </GlassCard>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: { width: '100%', maxWidth: 380 },
});
