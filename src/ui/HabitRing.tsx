// The segmented ring: one arc per habit the day counts, starting at 12 o'clock, in the habit's colour when
// ticked and grey when not. A day without a file is all grey.
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { habitsOn, isDone, type DayFields } from '../days/dayFields';
import type { Habit } from '../settings/sharedSettings';
import { useTheme } from './appearance';

interface Props {
  habits: Habit[];
  day: string; // YYYY-MM-DD
  fields: DayFields | null;
  size: number;
  stroke: number;
  label?: string;
}

export function HabitRing({ habits, day, fields, size, stroke, label }: Props) {
  const t = useTheme();
  const active = habitsOn(habits, day, fields);
  const done = active.filter((h) => isDone(fields, h.id)).length;
  const c = size / 2;
  const r = c - stroke / 2;
  const circumference = 2 * Math.PI * r;
  const n = active.length;
  const step = n ? circumference / n : circumference;
  // Round caps reach stroke/2 past each end, so the gap must be wider than the stroke to show.
  const gap = n > 1 ? stroke + 3 : 0;
  const arc = Math.max(step - gap, 0.01);

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`${done} of ${n} habits done`}
      style={{ width: size, height: size }}>
      {/* Arcs start at 3 o'clock; the turned view puts the first at 12 (an svg transform-origin warns on web). */}
      <View style={{ transform: [{ rotate: '-90deg' }] }}>
        <Svg width={size} height={size}>
          {active.map((h, i) => (
            <Circle
              key={h.id}
              testID="ring-arc"
              cx={c}
              cy={c}
              r={r}
              fill="none"
              stroke={isDone(fields, h.id) ? h.color : t.line}
              strokeWidth={stroke}
              strokeLinecap={n > 1 ? 'round' : 'butt'}
              strokeDasharray={`${arc} ${circumference - arc}`}
              strokeDashoffset={-(i * step + gap / 2)}
            />
          ))}
        </Svg>
      </View>
      {label !== undefined && (
        <View style={[StyleSheet.absoluteFill, styles.center]} pointerEvents="none">
          <Text style={{ color: t.ink, fontSize: Math.round(size / 5), fontWeight: '700', letterSpacing: -0.5 }}>{label}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({ center: { alignItems: 'center', justifyContent: 'center' } });
