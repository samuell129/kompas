// One row per active habit: a tick circle in the habit's colour, its icon and name. Tapping saves
// at once into that day's file (habit-<id>: true, or the field removed).
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { activeHabits, habitKey, isDone } from '../days/dayFields';
import { useDayFields, useDayWriter } from '../days/useDay';
import { useSharedSettings } from '../settings/useSharedSettings';
import { useTheme } from './appearance';

export function HabitRows({ dateKey }: { dateKey: string }) {
  const t = useTheme();
  const { habits } = useSharedSettings();
  const fields = useDayFields(dateKey);
  const writer = useDayWriter(dateKey);

  return (
    <View>
      {activeHabits(habits).map((h) => {
        const checked = isDone(fields, h.id);
        return (
          <Pressable
            key={h.id}
            accessibilityRole="checkbox"
            accessibilityLabel={h.name}
            accessibilityState={{ checked }}
            onPress={() => writer.set(habitKey(h.id), !checked)}
            style={({ pressed }) => [styles.row, { gap: t.space.md }, pressed && { opacity: 0.6 }]}>
            <TickCircle color={h.color} checked={checked} />
            <Text style={styles.icon}>{h.icon}</Text>
            <Text style={[t.type.body, { color: t.ink, flex: 1 }]} numberOfLines={1}>
              {h.name}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** The round tick: an outline in `color`, filled with a white check when checked. */
export function TickCircle({ color, checked, size = 24 }: { color: string; checked: boolean; size?: number }) {
  return (
    <View
      style={[
        styles.tick,
        { width: size, height: size, borderRadius: size / 2, borderColor: color },
        checked && { backgroundColor: color },
      ]}>
      {checked && <Text style={styles.check}>✓</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 44 },
  tick: { borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  check: { color: '#fff', fontSize: 14, fontWeight: '800', lineHeight: 16 },
  icon: { fontSize: 18, width: 24, textAlign: 'center' },
});
