// The project timeline (spec 8.6): a column per day, a bar per dated task, diamonds for milestones,
// a red line on the project's due day, a blue line for today, and arrows from a task to the tasks
// waiting on it. Wider than the screen, it scrolls sideways.
import { ScrollView, Text, View } from 'react-native';
import Svg, { G, Line, Polygon, Rect, Text as SvgText } from 'react-native-svg';
import { addDays, dayKey, parseKey } from '../days/dates';
import { useTheme } from '../ui/useTheme';
import type { TimelineData } from './timelineData';

const DAY_W = 26;
const HEAD_H = 34; // month and day numbers
const LANE_H = 22; // the milestone lane
const ROW_H = 30;
const BAR_H = 20;

/** The days of the columns, from `from`: calendar days, so a clock change can't shift them. */
export function dayColumns(from: string, count: number): Date[] {
  return Array.from({ length: count }, (_, i) => parseKey(addDays(from, i)));
}

const daysBetween = (a: string, b: string) => Math.round((parseKey(b).getTime() - parseKey(a).getTime()) / 86_400_000);

export function Timeline({ data, now }: { data: TimelineData; now: Date }) {
  const t = useTheme();
  const { range, rows, milestones, arrows } = data;
  if (rows.length === 0 && milestones.length === 0) {
    return <Text style={[t.type.small, { color: t.mute }]}>Tasks and milestones with a date show here</Text>;
  }

  const count = daysBetween(range.from, range.to) + 1;
  const width = count * DAY_W;
  const height = HEAD_H + LANE_H + rows.length * ROW_H + 6;
  const x = (day: string) => daysBetween(range.from, day) * DAY_W;
  const rowY = (i: number) => HEAD_H + LANE_H + i * ROW_H + (ROW_H - BAR_H) / 2;
  const index = new Map(rows.map((r, i) => [r.taskId, i]));
  const days = dayColumns(range.from, count);
  const today = dayKey(now);

  return (
    <View style={{ gap: 4 }}>
      {data.clipped && (
        <Text
          style={[t.type.small, { color: t.danger }]}
        >{`Some dates are far away (a typo in the year?); the timeline stops at ${range.to}`}</Text>
      )}
      <ScrollView horizontal showsHorizontalScrollIndicator>
        <View
          accessible
          accessibilityRole="image"
          accessibilityLabel={`Timeline: ${rows.length} tasks with dates, ${milestones.length} milestones`}
          style={{ width, height }}
        >
          <Svg width={width} height={height}>
            {/* Day columns: weekends shaded, the 1st of a month named. */}
            {days.map((d, i) => {
              const weekend = d.getDay() === 0 || d.getDay() === 6;
              return (
                <Rect
                  key={`c${i}`}
                  x={i * DAY_W}
                  y={HEAD_H}
                  width={DAY_W}
                  height={height - HEAD_H}
                  fill={weekend ? t.line : 'transparent'}
                  opacity={0.35}
                />
              );
            })}
            {days.map((d, i) => (
              <SvgText key={`d${i}`} x={i * DAY_W + DAY_W / 2} y={HEAD_H - 6} fontSize={11} fill={t.mute} textAnchor="middle">
                {String(d.getDate())}
              </SvgText>
            ))}
            {days.map((d, i) =>
              d.getDate() === 1 || i === 0 ? (
                <SvgText key={`m${i}`} x={i * DAY_W + 2} y={12} fontSize={11} fontWeight="600" fill={t.ink}>
                  {d.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })}
                </SvgText>
              ) : null,
            )}

            {/* Bars. */}
            {rows.map((r, i) => {
              const w = (daysBetween(r.from, r.to) + 1) * DAY_W - 4;
              return (
                <Rect
                  key={r.taskId}
                  x={x(r.from) + 2}
                  y={rowY(i)}
                  width={w}
                  height={BAR_H}
                  rx={6}
                  fill={r.done ? t.line : t.fill}
                  opacity={r.done ? 0.9 : 0.85}
                />
              );
            })}
            {rows.map((r, i) => (
              <SvgText key={`l${r.taskId}`} x={x(r.from) + 8} y={rowY(i) + BAR_H / 2 + 4} fontSize={12} fill={r.done ? t.mute : '#ffffff'}>
                {r.title}
              </SvgText>
            ))}

            {/* Arrows: from the end of the task that must finish to the start of the one waiting on it. */}
            {arrows.map((a) => {
              const fi = index.get(a.from)!;
              const ti = index.get(a.to)!;
              const from = rows[fi];
              const to = rows[ti];
              const x1 = x(from.to) + DAY_W - 2;
              const y1 = rowY(fi) + BAR_H / 2;
              const x2 = x(to.from) + 2;
              const y2 = rowY(ti) + BAR_H / 2;
              return (
                <G key={`${a.from}>${a.to}`}>
                  <Line x1={x1} y1={y1} x2={x2 - 5} y2={y2} stroke={t.ink} strokeWidth={1.5} opacity={0.7} />
                  <Polygon points={`${x2},${y2} ${x2 - 7},${y2 - 4} ${x2 - 7},${y2 + 4}`} fill={t.ink} opacity={0.7} />
                </G>
              );
            })}

            {/* Milestones: diamonds in their own lane. */}
            {milestones.map((m, i) => {
              const cx = x(m.date) + DAY_W / 2;
              const cy = HEAD_H + LANE_H / 2;
              return (
                <Polygon
                  key={`ms${i}`}
                  points={`${cx},${cy - 7} ${cx + 7},${cy} ${cx},${cy + 7} ${cx - 7},${cy}`}
                  fill={m.done ? t.mute : t.ink}
                />
              );
            })}

            {/* The project's due day (its end) and today (its middle). */}
            {data.dueDay ? <Line x1={x(data.dueDay) + DAY_W} y1={HEAD_H} x2={x(data.dueDay) + DAY_W} y2={height} stroke={t.danger} strokeWidth={2} /> : null}
            <Line
              x1={x(today) + DAY_W / 2}
              y1={HEAD_H}
              x2={x(today) + DAY_W / 2}
              y2={height}
              stroke={t.fill}
              strokeWidth={2}
              strokeDasharray="4 3"
            />
          </Svg>
        </View>
      </ScrollView>
    </View>
  );
}
