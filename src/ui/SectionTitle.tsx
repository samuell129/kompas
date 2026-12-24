// A heading on the page with its lines in a card under it, and what it adds at its end ("+ Link").
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { addText } from './addText';
import { useTheme } from './appearance';
import { SECTION_HEADING } from './heading';
import { shrink } from './press';
import { Pressable } from './Pressable';
import { NOT_PRINTED } from './paper';

/** A quiet blue button of words. */
export function TextButton({
  label,
  onPress,
  danger,
  accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  danger?: boolean;
  accessibilityLabel?: string;
}) {
  const t = useTheme();
  return (
    <Pressable
      {...NOT_PRINTED}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      hitSlop={6}
      onPress={onPress}
      style={({ pressed }) => [styles.button, shrink(pressed)]}
    >
      <Text style={[styles.buttonText, { color: danger ? t.onWallDanger : t.onWallLink }]}>{addText(label)}</Text>
    </Pressable>
  );
}

export function SectionTitle({ title, note, right }: { title: string; note?: string; right?: ReactNode }) {
  const t = useTheme();
  return (
    <View style={styles.head}>
      <Text {...SECTION_HEADING} style={[t.type.section, { color: t.onWall, flexShrink: 1 }]}>
        {title}
      </Text>
      {note ? <Text style={[styles.note, { color: t.onWall2 }]}>{note}</Text> : null}
      <View style={styles.right}>{right}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 32, marginTop: 8 },
  note: { fontSize: 14, flexShrink: 0 },
  right: { marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: 4 },
  button: { minHeight: 32, justifyContent: 'center', paddingHorizontal: 4 },
  buttonText: { fontSize: 16, fontWeight: '600' },
});
