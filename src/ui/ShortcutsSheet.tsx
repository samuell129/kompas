// Keyboard shortcuts: a small sheet listing them, opened from the page menu or with the ? key.
// Mounted once in the root layout; it listens on the shortcut bus.
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Modal } from './Modal';
import { Button } from './controls';
import { GlassCard } from './glass';
import { onShortcut, SHORTCUT_LIST } from './shortcuts';
import { useTheme } from './useTheme';
import { SECTION_HEADING } from './heading';

export function ShortcutsSheet() {
  const t = useTheme();
  const [open, setOpen] = useState(false);
  useEffect(() => onShortcut('shortcuts', () => setOpen(true)), []);
  if (!open) return null;
  const close = () => setOpen(false);
  return (
    <Modal transparent animationType="none" visible onRequestClose={close}>
      <View style={[styles.backdrop, { backgroundColor: 'rgba(0,0,0,0.35)' }]}>
        <GlassCard style={[styles.sheet, { gap: t.space.md }]}>
          <Text {...SECTION_HEADING} style={[t.type.section, { color: t.ink }]}>
            Keyboard shortcuts
          </Text>
          {SHORTCUT_LIST.map((s) => (
            <View key={s.keys} style={styles.row}>
              <Text style={[styles.keys, { color: t.ink }]}>{s.keys}</Text>
              <Text style={{ color: t.mute, flex: 1 }}>{s.does}</Text>
            </View>
          ))}
          <Text style={[t.type.small, { color: t.mute }]}>On a Mac, use ⌘ for Ctrl.</Text>
          <View style={styles.buttons}>
            <Button label="Done" onPress={close} />
          </View>
        </GlassCard>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16 },
  sheet: { width: '100%', maxWidth: 440 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  keys: { minWidth: 110, fontWeight: '600', fontVariant: ['tabular-nums'] },
  buttons: { flexDirection: 'row', justifyContent: 'flex-end' },
});
