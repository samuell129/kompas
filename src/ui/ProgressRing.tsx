// A ring that fills clockwise from 12 o'clock to `percent`, with the number in the middle.
import { Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { useTheme } from './useTheme';

export function ProgressRing({
  percent,
  size = 44,
  stroke = 5,
  color,
  caption,
  bare,
}: {
  percent: number;
  size?: number;
  stroke?: number;
  /** The arc's colour; default the accent. */
  color?: string;
  /** A small word under the percent ("habits"). */
  caption?: string;
  /** The number without its % sign, for a small ring in a line. */
  bare?: boolean;
}) {
  const t = useTheme();
  const c = size / 2;
  const r = c - stroke / 2;
  const circumference = 2 * Math.PI * r;
  const filled = (Math.min(100, Math.max(0, percent)) / 100) * circumference;

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`${percent} % done`} style={{ width: size, height: size }}>
      {/* Arcs start at 3 o'clock; the turned view puts the start at 12 (as in HabitRing). */}
      <View style={{ transform: [{ rotate: '-90deg' }] }}>
        <Svg width={size} height={size}>
          <Circle cx={c} cy={c} r={r} fill="none" stroke={t.line} strokeWidth={stroke} />
          {filled > 0 && (
            <Circle
              cx={c}
              cy={c}
              r={r}
              fill="none"
              stroke={color ?? t.fill}
              strokeWidth={stroke}
              strokeLinecap="round"
              strokeDasharray={`${filled} ${circumference}`}
            />
          )}
        </Svg>
      </View>
      <View style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center' }}>
        <Text
          style={[
            t.type.small,
            { color: t.ink, fontWeight: caption ? '800' : '600', fontSize: bare ? 12 : size * (caption ? 0.22 : 0.26) },
          ]}
        >
          {bare ? percent : `${percent}%`}
        </Text>
        {caption ? <Text style={{ color: t.mute, fontSize: Math.max(11, size * 0.1) }}>{caption}</Text> : null}
      </View>
    </View>
  );
}
