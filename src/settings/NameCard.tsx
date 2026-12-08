import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { useSettings } from '../notes/NotesContext';
import { useTheme } from '../ui/useTheme';
import { GlassCard } from '../ui/glass';
import { TextField } from '../ui/controls';
import { useSharedSettings } from './useSharedSettings';

/** "Your name" for Home's greeting, shared by every device through .kompas/settings.md. Saves on blur. */
export function NameCard() {
  const t = useTheme();
  const settings = useSettings();
  const { name } = useSharedSettings();
  const [value, setValue] = useState(name);
  // Follow a name saved elsewhere (another device, after sync) — React's pattern for derived state.
  const [seen, setSeen] = useState(name);
  if (name !== seen) {
    setSeen(name);
    setValue(name);
  }
  const save = () => {
    const next = value.trim();
    if (next !== name) settings.update({ name: next }).catch((e) => console.warn('Saving name failed', e));
  };
  return (
    <GlassCard style={styles.card}>
      <Text accessibilityRole="header" style={[t.type.section, { color: t.ink }]}>
        Your name
      </Text>
      <TextField
        value={value}
        onChangeText={setValue}
        onBlur={save}
        onSubmitEditing={save}
        placeholder="Shown in Home's greeting"
        accessibilityLabel="Your name"
        returnKeyType="done"
        autoCapitalize="words"
      />
    </GlassCard>
  );
}

const styles = StyleSheet.create({ card: { gap: 12 } });
