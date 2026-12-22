// Weight and sleep as a line you slide over (22 Dec 2026, docs/mockups/round-3/charts.html). Days without an
// entry are crossed by a dotted line, so a gap never looks like a measurement.
import { useId, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop } from 'react-native-svg';
import { ChartSlide } from '../ui/ChartSlide';
import { useTheme } from '../ui/useTheme';
import { runs, smooth, trendScale, type Point } from './trend';

const HEIGHT = 112;
const TOP = 8;
const BOTTOM = 104;
/** For the numbers of the scale, at the right. */
const SCALE = 36;
const SIDE = 6;

export function TrendLine({
  label,
  values,
  picked,
  onPick,
  valueText,
  show,
  first,
}: {
  label: string;
  /** One for each day, today last; at least one is a number. */
  values: (number | null)[];
  picked: number;
  onPick: (i: number) => void;
  valueText: string;
  show: (v: number) => string;
  /** The first day's name. */
  first: string;
}) {
  const t = useTheme();
  const [width, setWidth] = useState(0);
  const wash = `wash${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const { low, high } = trendScale(values.filter((v): v is number => v !== null));
  const right = width - SCALE;
  const step = (right - 2 * SIDE) / (values.length - 1);
  const x = (i: number) => SIDE + step * i;
  const y = (v: number) => BOTTOM - ((BOTTOM - TOP) * (v - low)) / (high - low);
  const point = (i: number): Point => [x(i), y(values[i] as number)];
  const parts = runs(values);
  const lines = parts.map((r) => smooth(r.map(point)));
  const start = parts[0][0];
  const lastRun = parts[parts.length - 1];
  const end = lastRun[lastRun.length - 1];
  const at = point(picked < 0 ? end : picked);
  const rows = [low, (low + high) / 2, high];
  return (
    <ChartSlide
      label={label}
      valueText={valueText}
      count={values.length}
      picked={picked}
      onPick={onPick}
      has={(i) => values[i] !== null}
      place={(part) => (part * width - SIDE) / step}
    >
      <View style={{ height: HEIGHT }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {width > SCALE + 60 && (
          <>
            <Svg width={width} height={HEIGHT}>
              <Defs>
                <LinearGradient id={wash} x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor={t.link} stopOpacity={0.2} />
                  <Stop offset="1" stopColor={t.link} stopOpacity={0.02} />
                </LinearGradient>
              </Defs>
              {rows.map((v) => (
                <Line key={v} x1={0} x2={right} y1={y(v)} y2={y(v)} stroke={t.line} strokeWidth={1} />
              ))}
              {end > start && (
                <Path d={`${lines.join('').replace(/(?!^)M/g, 'L')}L${x(end)} ${BOTTOM}L${x(start)} ${BOTTOM}Z`} fill={`url(#${wash})`} />
              )}
              {parts.map((r, i) =>
                r.length > 1 ? (
                  <Path key={r[0]} testID="trend-run" d={lines[i]} fill="none" stroke={t.link} strokeWidth={2} strokeLinecap="round" />
                ) : (
                  <Circle key={r[0]} testID="trend-run" cx={x(r[0])} cy={point(r[0])[1]} r={3} fill={t.link} />
                ),
              )}
              {parts.slice(1).map((r, i) => {
                const [x1, y1] = point(parts[i][parts[i].length - 1]);
                const [x2, y2] = point(r[0]);
                return (
                  <Line key={r[0]} testID="trend-gap" x1={x1} y1={y1} x2={x2} y2={y2} stroke={t.mute} strokeWidth={1.5} strokeDasharray="2 4" strokeLinecap="round" />
                );
              })}
              {picked >= 0 && <Line x1={at[0]} x2={at[0]} y1={2} y2={BOTTOM} stroke={t.mute} strokeWidth={1} />}
              <Circle cx={at[0]} cy={at[1]} r={5} fill={t.link} stroke={t.solidCard} strokeWidth={2} />
            </Svg>
            {rows.map((v) => (
              <Text key={v} style={[styles.scale, { top: y(v) - 8, color: t.mute }]}>
                {show(v)}
              </Text>
            ))}
          </>
        )}
      </View>
      <View style={[styles.days, { marginRight: SCALE }]}>
        <Text style={[styles.day, { color: t.mute }]}>{first}</Text>
        <Text style={[styles.day, { color: t.mute }]}>Today</Text>
      </View>
    </ChartSlide>
  );
}

const styles = StyleSheet.create({
  scale: { position: 'absolute', right: 0, fontSize: 11, lineHeight: 16 },
  days: { flexDirection: 'row', justifyContent: 'space-between' },
  day: { fontSize: 11, lineHeight: 16 },
});
