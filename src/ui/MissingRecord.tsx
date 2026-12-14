// What a task or project screen shows while its record is not in the index: "Opening…" at first
// (a link opened before the files are read, or a record just made on another device), and only
// after GONE_AFTER_MS that it is gone.
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button } from './controls';
import { useTheme } from './useTheme';

export const GONE_AFTER_MS = 1000;

export function MissingRecord({ what, onBack }: { what: 'task' | 'project' | 'goal' | 'routine'; onBack: () => void }) {
  const t = useTheme();
  const [gone, setGone] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setGone(true), GONE_AFTER_MS);
    return () => clearTimeout(id);
  }, []);
  return (
    <View style={[styles.gone, { gap: t.space.md }]}>
      <Text style={[t.type.body, { color: t.onWall }]}>{gone ? `This ${what} is gone` : 'Opening…'}</Text>
      {gone && <Button label="Back" variant="secondary" onPress={onBack} />}
    </View>
  );
}

const styles = StyleSheet.create({
  gone: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
});
