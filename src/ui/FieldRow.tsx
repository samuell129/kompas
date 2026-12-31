// One property of a thing as a line: its name, its value, and the way to change it under it after a tap
// (Apple redesign, 24 Dec 2026). FieldGroup is the card such lines share.
import { Children, isValidElement, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { useTheme } from './appearance';
import { GlassCard } from './glass';
import { rowPress } from './press';
import { Pressable } from './Pressable';

export function FieldRow({
  label,
  value,
  warn,
  children,
  startOpen,
}: {
  label: string;
  /** Words, or a pill. */
  value: ReactNode;
  warn?: boolean;
  /** How it is changed. */
  children: ReactNode;
  startOpen?: boolean;
}) {
  const t = useTheme();
  const [open, setOpen] = useState(!!startOpen);
  const words = typeof value === 'string';
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={words ? `${label}: ${value}` : label}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={({ pressed }) => [styles.row, rowPress(pressed)]}
      >
        <Text style={[styles.text, { color: t.mute }]}>{label}</Text>
        <View style={styles.value}>
          {words ? (
            <Text numberOfLines={2} style={[styles.text, styles.right, { color: warn ? t.danger : t.ink }]}>
              {value}
            </Text>
          ) : (
            value
          )}
        </View>
        <SymbolView
          name={
            {
              ios: open ? 'chevron.up' : 'chevron.up.chevron.down',
              android: 'unfold_more',
              web: open ? 'expand_less' : 'unfold_more',
            } as never
          }
          tintColor={t.mute}
          size={16}
        />
      </Pressable>
      {open && <View style={styles.editor}>{children}</View>}
    </View>
  );
}

const PAD = { paddingHorizontal: 16, paddingVertical: 2 };

/** The lines in one card, a thin line between them. */
export function FieldGroup({ children, testID }: { children: ReactNode; testID?: string }) {
  const t = useTheme();
  const rows = Children.toArray(children);
  return (
    <GlassCard style={PAD} testID={testID}>
      {rows.map((row, i) => (
        // Its own key, not its place: a line that appears above an open one must not close it.
        <View key={isValidElement(row) ? row.key : i} style={i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.line }}>
          {row}
        </View>
      ))}
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 46 },
  text: { fontSize: 16, lineHeight: 22 },
  value: { flex: 1, minWidth: 0, alignItems: 'flex-end' },
  right: { textAlign: 'right' },
  editor: { paddingBottom: 12, gap: 8 },
});
