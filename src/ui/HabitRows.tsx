// One row per active habit: a tick circle in the habit's colour, its icon and name. Tapping saves
// at once into that day's file (habit-<id>: true, or the field removed).
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from './Pressable';
import Svg, { Path } from 'react-native-svg';
import { activeHabits, habitKey, isDone } from '../days/dayFields';
import { useDayFields, useDayWriter } from '../days/useDay';
import { useSharedSettings } from '../settings/useSharedSettings';
import { useTheme } from './appearance';
import { withAlpha } from './controls';
import { rowPress } from './press';
import { usePop } from './motion';

/**
 * `icons` shows each habit's emoji; `divided` draws a hairline between rows (the Habits page);
 * `home` is the Home card's look: a soft halo round each tick, bold names and a colour dot at the end.
 */
/** The tick inside a done habit's circle: plain black (owner, 2026-12-14). */
export const HABIT_CHECK = '#000000';

export function HabitRows({
  dateKey,
  icons = true,
  divided = false,
  home = false,
}: {
  dateKey: string;
  icons?: boolean;
  divided?: boolean;
  home?: boolean;
}) {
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
            style={({ pressed }) => [
              styles.row,
              { gap: t.space.md },
              (divided || home) && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.line },
              rowPress(pressed),
            ]}
          >
            {home ? (
              <View style={[styles.halo, { backgroundColor: withAlpha(h.color, checked ? 0.3 : 0.14) }]}>
                <TickCircle color={h.color} checked={checked} check={HABIT_CHECK} />
              </View>
            ) : (
              <TickCircle color={h.color} checked={checked} check={HABIT_CHECK} />
            )}
            {icons && <Text style={styles.icon}>{h.icon}</Text>}
            <Text style={[t.type.body, { color: t.ink, flex: 1 }]} numberOfLines={1}>
              {h.name}
            </Text>
            {home && <View style={[styles.dot, { backgroundColor: h.color }]} />}
          </Pressable>
        );
      })}
    </View>
  );
}

/** The round tick: an outline in `color`, filled with a white check when checked. */
/** `check` is the tick's colour: white by default, black for habits (owner, 2026-12-14). */
export function TickCircle({
  color,
  checked,
  size = 24,
  check = '#fff',
}: {
  color: string;
  checked: boolean;
  size?: number;
  check?: string;
}) {
  const pop = usePop(checked);
  return (
    <View
      style={[
        styles.tick,
        { width: size, height: size, borderRadius: size / 2, borderColor: color },
        checked && { backgroundColor: color },
        pop,
      ]}
    >
      {checked && (
        // A bold tick with round ends, short left stroke and long right one (owner's reference, 2026-12-14).
        <Svg testID="tick" width={size * 0.62} height={size * 0.62} viewBox="0 0 24 24">
          <Path d="M5.5 12.5 L10 17 L18.5 7.5" stroke={check} strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </Svg>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 44 },
  tick: { borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  icon: { fontSize: 18, width: 24, textAlign: 'center' },
  halo: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', marginLeft: -5 },
  dot: { width: 6, height: 6, borderRadius: 3 },
});
