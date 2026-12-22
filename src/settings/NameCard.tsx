import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { useSettings } from '../notes/NotesContext';
import { useTheme } from '../ui/useTheme';
import { GlassCard } from '../ui/glass';
import { TextField } from '../ui/controls';
import { useSharedSettings } from './useSharedSettings';
import { SECTION_HEADING } from '../ui/heading';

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
  const [error, setError] = useState<string | null>(null);
  const save = () => {
    const next = value.trim();
    if (next === name) return;
    setError(null);
    settings.update({ name: next }).catch((e: unknown) => {
      console.warn('Saving name failed', e);
      setError(`Not saved: ${e instanceof Error ? e.message : String(e)}`);
    });
  };
  return (
    <GlassCard style={styles.card}>
      <Text {...SECTION_HEADING} style={[t.type.section, { color: t.ink }]}>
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
      {error ? <Text style={{ color: t.danger }}>{error}</Text> : null}
    </GlassCard>
  );
}

const styles = StyleSheet.create({ card: { gap: 12 } });
