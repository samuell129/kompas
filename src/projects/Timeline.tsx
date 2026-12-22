// The project timeline (spec 8.6): a column per day, a bar per dated task, diamonds for milestones,
// a red line on the project's due day, a dashed line for today, and arrows from a task to the tasks
// waiting on it. Wider than the screen, it scrolls sideways and opens with today in view.
// HIG review (owner, 2026-12-14): a title that doesn't fit its bar goes beside it in ink; every bar is
// a button (44 pt row) that opens its task and reads its days to VoiceOver; milestones, Today and Due
// are named; text follows the system text size; the first month name never collides with the next.
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Platform, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import Svg, { G, Line, Polygon, Rect, Text as SvgText } from 'react-native-svg';
import { addDays, dayKey, parseKey } from '../days/dates';
import { useTheme } from '../ui/useTheme';
import type { TimelineData, TimelineRow } from './timelineData';
import { shrink } from '../ui/press';

const ROW_H = 44; // a bar's row is its tap target
const BAR_H = 24;
const GAP = 6; // between a bar and a title beside it
// SVG text doesn't take the page's font on the web (it falls back to Times): give it the system one.
const SVG_FONT = Platform.select({
  web: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
  default: undefined,
});

/** The days of the columns, from `from`: calendar days, so a clock change can't shift them. */
export function dayColumns(from: string, count: number): Date[] {
  return Array.from({ length: count }, (_, i) => parseKey(addDays(from, i)));
}

const daysBetween = (a: string, b: string) => Math.round((parseKey(b).getTime() - parseKey(a).getTime()) / 86_400_000);

/** Room for a few letters of a title; with less, the title may start out of view. */
const MIN_TITLE = 60;

/** A rough text width, enough to choose where a title goes. */
const textWidth = (title: string, fontSize: number) => title.length * fontSize * 0.56 + 12;

/** Where a bar's title goes: inside if it fits, else after the bar, else (near the end) before it. One that
 *  fits nowhere goes after, where its end is cut and not its start. */
export function labelSide(barX: number, barW: number, title: string, fontSize: number, total: number): 'inside' | 'after' | 'before' {
  const w = textWidth(title, fontSize);
  if (w <= barW) return 'inside';
  if (barX + barW + GAP + w <= total) return 'after';
  return barX - GAP - w >= 0 ? 'before' : 'after';
}

/** Columns that name their month: every 1st, and the first column unless a 1st follows within 3 days. */
export function monthLabelColumns(days: Date[]): number[] {
  const firsts = days.flatMap((d, i) => (d.getDate() === 1 ? [i] : []));
  const crowded = firsts.some((i) => i > 0 && i <= 3);
  return firsts[0] === 0 || crowded ? firsts : [0, ...firsts];
}

/** The opening scroll: today a third of the way in, never past either end. */
export function firstScroll(todayX: number, viewport: number, content: number): number {
  return Math.max(0, Math.min(content - viewport, todayX - viewport / 3));
}

const longDay = (key: string) => parseKey(key).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });

/** What VoiceOver reads for a bar. */
export function barLabel(r: TimelineRow, waitsOn: string[]): string {
  const days = r.from === r.to ? longDay(r.from) : `${longDay(r.from)} to ${longDay(r.to)}`;
  return [r.title, days, r.done ? 'done' : '', waitsOn.length ? `waits on ${waitsOn.join(', ')}` : ''].filter(Boolean).join(', ');
}

export function Timeline({ data, now, onOpenTask }: { data: TimelineData; now: Date; onOpenTask?: (id: string) => void }) {
  const t = useTheme();
  const scale = Math.min(Math.max(useWindowDimensions().fontScale || 1, 1), 1.6);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [viewport, setViewport] = useState(0);
  const { range, rows, arrows } = data;
  // In a clipped timeline a task from outside it stands at the edge, still a button; a milestone and the due line go.
  const inRange = (day: string) => !data.clipped || (day >= range.from && day <= range.to);
  const milestones = data.milestones.filter((m) => inRange(m.date));

  const DAY_W = Math.round(26 * scale);
  const label = t.type.small.fontSize;
  const caption = Math.round(11 * scale);
  const HEAD_H = Math.round(54 * scale); // month, day numbers, then the Today and Due tags
  const LANE_H = Math.round(30 * scale); // the milestone lane
  // At least as many days as fill the card: a project of a few days has room for its titles.
  const count =
    rows.length || milestones.length ? Math.max(daysBetween(range.from, range.to) + 1, data.clipped ? 0 : Math.floor(viewport / DAY_W)) : 0;
  const width = count * DAY_W;
  const height = HEAD_H + LANE_H + rows.length * ROW_H + 6;
  const inside = (day: string) => (inRange(day) ? day : day < range.from ? range.from : range.to);
  const x = (day: string) => daysBetween(range.from, inside(day)) * DAY_W;
  const today = dayKey(now);
  const todayIn = today >= range.from && today <= range.to;

  useEffect(() => {
    if (viewport > 0 && width > 0) scroll.current?.scrollTo({ x: firstScroll(x(today) + DAY_W / 2, viewport, width), animated: false });
    // Once, when the timeline first knows how wide it is shown.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewport > 0]);

  if (count === 0) {
    return <Text style={[t.type.small, { color: t.mute }]}>Tasks and milestones with a date show here</Text>;
  }

  const days = dayColumns(range.from, count);
  const rowTop = (i: number) => HEAD_H + LANE_H + i * ROW_H;
  const barTop = (i: number) => rowTop(i) + (ROW_H - BAR_H) / 2;
  const index = new Map(rows.map((r, i) => [r.taskId, i]));
  const titleOf = new Map(rows.map((r) => [r.taskId, r.title]));
  const months = new Set(monthLabelColumns(days));
  const dueX = data.dueDay && inRange(data.dueDay) ? x(data.dueDay) + DAY_W : null;
  const todayX = x(today) + DAY_W / 2;
  const opensAt = viewport > 0 ? firstScroll(todayX, viewport, width) : 0;
  // Close together, their names stand on the outer sides of the two lines instead of over each other.
  const near = todayIn && dueX !== null && Math.abs(dueX - todayX) < 40 * scale;
  const dueFirst = near && dueX < todayX;

  return (
    <View style={{ gap: 4 }}>
      {data.clipped && (
        <Text
          style={[t.type.small, { color: t.danger }]}
        >{`The dates are too far apart to draw them all (a typo in a year?). This shows ${range.from} to ${range.to}; tasks outside it stand at its edge.`}</Text>
      )}
      <ScrollView
        testID="timeline-scroll"
        ref={scroll}
        horizontal
        showsHorizontalScrollIndicator
        onLayout={(e) => setViewport(e.nativeEvent.layout.width)}
      >
        <View style={{ width, height }}>
          {/* The drawing: columns, day and month names, lines and arrows. VoiceOver reads the bars instead. */}
          <View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={{ position: 'absolute', left: 0, top: 0 }}
          >
            <Svg width={width} height={height}>
              {days.map((d, i) =>
                d.getDay() === 0 || d.getDay() === 6 ? (
                  <Rect key={`c${i}`} x={i * DAY_W} y={HEAD_H} width={DAY_W} height={height - HEAD_H} fill={t.glass2} />
                ) : null,
              )}
              {days.map((d, i) => (
                <SvgText
                  key={`d${i}`}
                  x={i * DAY_W + DAY_W / 2}
                  y={Math.round(32 * scale)}
                  fontFamily={SVG_FONT}
                  fontSize={caption}
                  fontWeight={dayKey(d) === today ? '700' : '400'}
                  fill={dayKey(d) === today ? t.ink : t.mute}
                  textAnchor="middle"
                >
                  {String(d.getDate())}
                </SvgText>
              ))}
              {days.map((d, i) =>
                months.has(i) ? (
                  <SvgText
                    key={`m${i}`}
                    x={i * DAY_W + 2}
                    y={Math.round(13 * scale)}
                    fontFamily={SVG_FONT}
                    fontSize={label}
                    fontWeight="600"
                    fill={t.ink}
                  >
                    {d.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })}
                  </SvgText>
                ) : null,
              )}

              {/* Arrows: from the end of the task that must finish to the start of the one waiting on it. */}
              {arrows.map((a) => {
                const fi = index.get(a.from)!;
                const ti = index.get(a.to)!;
                const x1 = x(rows[fi].to) + DAY_W - 2;
                const y1 = barTop(fi) + BAR_H / 2;
                const x2 = x(rows[ti].from) + 2;
                const y2 = barTop(ti) + BAR_H / 2;
                return (
                  <G key={`${a.from}>${a.to}`}>
                    <Line x1={x1} y1={y1} x2={x2 - 5} y2={y2} stroke={t.ink} strokeWidth={1.5} opacity={0.6} />
                    <Polygon points={`${x2},${y2} ${x2 - 7},${y2 - 4} ${x2 - 7},${y2 + 4}`} fill={t.ink} opacity={0.6} />
                  </G>
                );
              })}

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

              {dueX !== null ? <Line x1={dueX} y1={HEAD_H - 4} x2={dueX} y2={height} stroke={t.danger} strokeWidth={2} /> : null}
              {todayIn ? (
                <Line
                  x1={todayX}
                  y1={HEAD_H - 4}
                  x2={todayX}
                  y2={height}
                  stroke={t.ink}
                  strokeWidth={1.5}
                  strokeDasharray="4 3"
                  opacity={0.7}
                />
              ) : null}
            </Svg>
          </View>

          {/* Today and Due, named above their lines. */}
          {todayIn ? (
            <Tag
              x={todayX}
              top={Math.round(36 * scale)}
              text="Today"
              color={t.ink}
              size={caption}
              side={near ? (dueFirst ? 'right' : 'left') : undefined}
            />
          ) : null}
          {dueX !== null ? (
            <Tag
              x={dueX}
              top={Math.round(36 * scale)}
              text="Due"
              color={t.danger}
              size={caption}
              side={near ? (dueFirst ? 'left' : 'right') : undefined}
            />
          ) : null}

          {/* Milestone names beside their diamonds. */}
          {milestones.map((m, i) => (
            <View
              key={`mn${i}`}
              accessible
              accessibilityLabel={`Milestone ${m.name}, ${longDay(m.date)}${m.done ? ', done' : ''}`}
              style={{ position: 'absolute', left: x(m.date) + DAY_W / 2 + 11, top: HEAD_H, height: LANE_H, justifyContent: 'center' }}
            >
              <Text numberOfLines={1} style={{ fontSize: label, fontWeight: '600', color: m.done ? t.mute : t.ink }}>
                {m.name}
              </Text>
            </View>
          ))}

          {/* Bars: each a button over its whole row, the title inside or beside it. */}
          {rows.map((r, i) => {
            const barX = x(r.from) + 2;
            const barW = (daysBetween(inside(r.from), inside(r.to)) + 1) * DAY_W - 4;
            const side = labelSide(barX, barW, r.title, label, width);
            const tw = textWidth(r.title, label);
            // A title before its bar starts where the timeline opens, so its end is cut and not its start.
            const space = barX - GAP - opensAt;
            const left =
              side === 'before' ? (space >= MIN_TITLE ? Math.max(opensAt, barX - GAP - tw) : Math.max(0, barX - GAP - tw)) : barX;
            const afterW = Math.max(0, Math.min(tw, width - (barX + barW + GAP)));
            const right = side === 'after' ? barX + barW + GAP + afterW : barX + barW;
            const boxW = Math.max(right - left, 44);
            const waitsOn = arrows.filter((a) => a.to === r.taskId).map((a) => titleOf.get(a.from)!);
            const inkText = r.done ? t.mute : t.ink;
            return (
              <Pressable
                key={r.taskId}
                accessibilityRole="button"
                accessibilityLabel={barLabel(r, waitsOn)}
                accessibilityHint="Opens the task"
                onPress={onOpenTask ? () => onOpenTask(r.taskId) : undefined}
                style={({ pressed }) => [
                  {
                    position: 'absolute',
                    left,
                    top: rowTop(i),
                    width: boxW,
                    height: ROW_H,
                  },
                  shrink(pressed),
                ]}
              >
                <View
                  style={{
                    position: 'absolute',
                    left: barX - left,
                    top: (ROW_H - BAR_H) / 2,
                    width: barW,
                    height: BAR_H,
                    borderRadius: 6,
                    backgroundColor: r.done ? t.line : t.fill,
                  }}
                />
                <Text
                  numberOfLines={1}
                  style={{
                    position: 'absolute',
                    top: (ROW_H - BAR_H) / 2 + 3,
                    fontSize: label,
                    color: side === 'inside' ? (r.done ? t.mute : t.onFill) : inkText,
                    ...(side === 'inside'
                      ? { left: barX - left + 6, width: barW - 8 }
                      : side === 'after'
                        ? { left: barX - left + barW + GAP, width: afterW }
                        : { left: 0, width: barX - left - GAP, textAlign: 'right' as const }),
                  }}
                >
                  {r.title}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}

/** A small name centred on a vertical line, or on one side of it. */
function Tag({
  x,
  top,
  text,
  color,
  size,
  side,
}: {
  x: number;
  top: number;
  text: string;
  color: string;
  size: number;
  side?: 'left' | 'right';
}) {
  const left = side === 'left' ? x - 60 : side === 'right' ? x : x - 30;
  const alignItems = side === 'left' ? 'flex-end' : side === 'right' ? 'flex-start' : 'center';
  return (
    <View testID={`tag-${text}`} style={{ position: 'absolute', left, width: 60, top, alignItems }}>
      <Text style={{ fontSize: size, fontWeight: '700', color }}>{text}</Text>
    </View>
  );
}
