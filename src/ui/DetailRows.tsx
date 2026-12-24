// What a thing's page says about it as lines (Apple redesign, 24 Dec 2026): a tap opens the way to change it. The ones
// with nothing in them wait together under "More details"; one filled in there stays there until the page opens again.
import { useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from './appearance';
import { FieldGroup, FieldRow } from './FieldRow';
import { NOT_PRINTED } from './paper';

export interface Detail {
  key: string;
  label: string;
  value: string;
  /** Nothing in it, and it may wait with the others. */
  empty?: boolean;
  editor: ReactNode;
}

export function DetailRows({ rows, testID }: { rows: Detail[]; testID?: string }) {
  const t = useTheme();
  const [late] = useState(() => {
    const none = rows.filter((r) => r.empty).map((r) => r.key);
    return new Set(none.length > 1 ? none : []);
  });
  const more = rows.filter((r) => late.has(r.key));
  const left = more.filter((r) => r.empty).length;
  return (
    <FieldGroup testID={testID}>
      {rows
        .filter((r) => !late.has(r.key))
        .map((r) => (
          <FieldRow key={r.key} label={r.label} value={r.value}>
            {r.editor}
          </FieldRow>
        ))}
      {more.length > 0 && (
        <View {...NOT_PRINTED}>
          <FieldRow label="More details" value={left ? `${left} empty` : 'All filled in'}>
            {more.map((r) => (
              <View key={r.key} style={styles.one}>
                <Text style={[styles.name, { color: t.mute }]}>{r.label}</Text>
                {r.editor}
              </View>
            ))}
          </FieldRow>
        </View>
      )}
    </FieldGroup>
  );
}

const styles = StyleSheet.create({
  one: { gap: 4 },
  name: { fontSize: 14, lineHeight: 18 },
});
