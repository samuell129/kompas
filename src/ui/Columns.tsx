// Columns of a full page on the PC's sheet, split by thin lines (Apple redesign, 24 Dec 2026).
import { Children, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from './appearance';

const GAP = 24;

/** `sizes`: a share of the room for each column, or its fixed width from 100 up. */
export function Columns({ sizes, children }: { sizes: number[]; children: ReactNode }) {
  const t = useTheme();
  return (
    <View style={styles.row}>
      {Children.toArray(children).map((column, i) => (
        <View
          key={i}
          style={[
            styles.column,
            (sizes[i] ?? 1) >= 100 ? { width: sizes[i] } : { flex: sizes[i] ?? 1 },
            i > 0 && { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: t.line, paddingLeft: GAP, marginLeft: GAP },
          ]}
        >
          {column}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'stretch' },
  column: { minWidth: 0, gap: 20 },
});
