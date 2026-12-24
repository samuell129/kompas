// Seven days as circles, filled when done; a tap ticks the day (Bible reading, workouts; Apple redesign, 24 Dec 2026).
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from './appearance';
import { shrink } from './press';
import { Pressable } from './Pressable';

export interface WeekDot {
  key: string;
  /** Two letters: Mo, Tu. */
  short: string;
  /** What a screen reader says. */
  label: string;
  done: boolean;
}

export function WeekDots({
  days,
  today,
  color,
  onToggle,
  testID,
}: {
  days: WeekDot[];
  today: string;
  color: string;
  onToggle: (day: WeekDot) => void;
  /** Each day's own, before its key. */
  testID?: string;
}) {
  const t = useTheme();
  return (
    <View style={styles.row}>
      {days.map((d) => {
        const later = d.key > today;
        const now = d.key === today;
        return (
          <Pressable
            key={d.key}
            testID={testID && `${testID}-${d.key}`}
            accessibilityRole="checkbox"
            accessibilityLabel={d.label}
            accessibilityState={{ checked: d.done, disabled: later }}
            disabled={later}
            onPress={() => onToggle(d)}
            style={({ pressed }) => [styles.day, shrink(pressed)]}
          >
            <Text style={[styles.name, { color: now ? t.ink : t.mute }, now && styles.now]}>{d.short}</Text>
            <View
              style={[
                styles.dot,
                { borderColor: d.done ? color : now ? t.ink : t.mute, backgroundColor: d.done ? color : 'transparent' },
                later && { opacity: 0.5 },
              ]}
            />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', maxWidth: 360 },
  day: { flex: 1, minWidth: 0, minHeight: 52, alignItems: 'center', justifyContent: 'center', gap: 6 },
  name: { fontSize: 12, lineHeight: 16 },
  now: { fontWeight: '700' },
  dot: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5 },
});
