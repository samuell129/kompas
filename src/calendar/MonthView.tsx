// The month grid (spec 8.10, restyled to the owner's mockup 2026-12-14): Monday … Sunday under MON … SUN.
// Wide windows: tall day cells with the holiday's name, multi-day bars, events as a coloured dot and a name, tasks as a
// circle and a name (overdue red, done struck through); when a day is full its tasks fold into one
// line ("3 tasks, overdue") and the rest into "+N more". The phone shows coloured dots.
// Hallmark B (owner, 18 Dec): no box per day; a thin line above each week, Saturday and Sunday lightly
// shaded, today a red dot behind the date. The chosen day (the day panel's) gets a blue frame, no tint
// (owner, 18 Dec).
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { NARROW_TABLE } from '../ui/narrowTable';
import { pageZoom, useWindowSize } from '../ui/useWindowSize';
import { THREE_COLUMNS } from '../ui/GlassTabBar';
import { Pressable } from '../ui/Pressable';
import Svg, { Circle, Path } from 'react-native-svg';
import { opticalCentre } from '../ui/opticalCentre';
import { useTheme } from '../ui/useTheme';
import type { CalEvent } from './event';
import { holidayOn } from './holidays';
import { isBarEvent, weekBars, type DayItem } from './layout';
import { STRIP, tintFill } from './tint';

export const CELL_H = 150;

/** A row's height on the PC: the rows share what is left of the window below the grid's top (owner, 21 Dec:
 *  "use whole screen"), never less than CELL_H. `top` 0 means not measured yet. */
export function monthCellHeight(windowH: number, top: number, rows: number, least = CELL_H): number {
  if (!top || !rows) return least;
  return Math.max(least, Math.floor((windowH - top - 30 - 130) / rows));
}
/** Room kept under the grid, to the window's bottom edge. */
const BOTTOM_GAP = 24;
/** On the PC's sheet (Apple redesign, 24 Dec 2026) the grid ends where the sheet does, and a small window gets lower rows. */
const SHEET = { gap: 15, least: 112 };
/** A day this wide has room for an event's time before its name; the day's own list always says it. */
const TIME_FITS = 180;

/** After the grid is drawn: grow or shrink each row by the space measured between the grid's bottom and the
 *  window's (21 Dec: the fixed guess above left an empty band in the PC app). Less than a pixel per row of
 *  difference changes nothing, so it settles after one step. */
export function fitCellHeight(cellH: number, gridBottom: number, windowH: number, rows: number, gap = BOTTOM_GAP, least = CELL_H): number {
  if (!rows) return cellH;
  return Math.max(least, cellH + Math.floor((windowH - gap - gridBottom) / rows));
}
const PAD = 6;
const HEAD_H = 22;
const LINE_H = 23;
const LANE_H = 23;
const HEAD = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DONE_ORANGE = '#FF9500';

const key = (i: DayItem) => `${i.kind}:${i.calendarId ?? ''}:${i.id}`;

type Line = { kind: 'item'; item: DayItem } | { kind: 'tasks'; count: number; overdue: boolean; allDone: boolean };

/** What a full day shows: lines that fit, tasks folded into one line when needed, and how many are left over. */
/** What a screen reader says for a day in the grid (Phase 6): "Thursday 24 December, today, Štědrý den, 2 items". */
export function dayLabel(day: string, o: { today: string; holiday?: string | null; count: number }): string {
  const [y, m, d] = day.split('-').map(Number);
  const date = new Date(y, m - 1, d).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '');
  const parts = [date];
  if (day === o.today) parts.push('today');
  if (o.holiday) parts.push(o.holiday);
  if (o.count) parts.push(`${o.count} ${o.count === 1 ? 'item' : 'items'}`);
  return parts.join(', ');
}

export function cellLines(items: DayItem[], fit: number, past: boolean): { lines: Line[]; more: number } {
  const all: Line[] = items.map((item) => ({ kind: 'item', item }));
  if (all.length <= fit) return { lines: all, more: 0 };
  const tasks = items.filter((i) => i.kind === 'task');
  let lines = all;
  if (tasks.length > 1) {
    const allDone = tasks.every((i) => i.task?.status === 'done');
    const overdue = past && tasks.some((i) => i.task?.status !== 'done');
    lines = [
      ...items.filter((i) => i.kind !== 'task').map((item) => ({ kind: 'item' as const, item })),
      { kind: 'tasks', count: tasks.length, overdue, allDone },
    ];
    if (lines.length <= fit) return { lines, more: 0 };
  }
  const shown = Math.max(fit - 1, 0);
  return { lines: lines.slice(0, shown), more: lines.length - shown };
}

/** A task's small circle: open, overdue (red, struck), or done (ticked). */
function TaskMark({ state, color }: { state: 'open' | 'overdue' | 'done'; color: string }) {
  return (
    <Svg width={10} height={10} viewBox="0 0 10 10">
      <Circle cx={5} cy={5} r={4} stroke={color} strokeWidth={1.2} fill="none" />
      {state === 'overdue' && <Path d="M2.3 7.7 L7.7 2.3" stroke={color} strokeWidth={1.2} />}
      {state === 'done' && <Path d="M3 5.2 L4.4 6.5 L7 3.7" stroke={color} strokeWidth={1.2} fill="none" />}
    </Svg>
  );
}

export function MonthView({
  rows,
  month,
  today,
  selected,
  wide,
  now,
  events,
  itemsOf,
  onPressDay,
  onAddTask,
  onOpen,
  flush,
  above,
}: {
  rows: { week: number; days: string[] }[];
  /** "YYYY-MM": days outside it are dimmed. */
  month: string;
  today: string;
  selected: string;
  wide: boolean;
  now?: Date;
  /** The shown events (for the bars). */
  events: CalEvent[];
  itemsOf: (day: string) => DayItem[];
  onPressDay: (day: string) => void;
  onAddTask: (day: string) => void;
  onOpen: (item: DayItem) => void;
  /** The grid goes to the sheet's edges, with a thin line between the days. */
  flush?: boolean;
  /** What stands over the grid: when it changes, the rows are measured again. */
  above?: string;
}) {
  const t = useTheme();
  void now;
  const box = useRef<ComponentRef<typeof View>>(null);
  const [top, setTop] = useState(0);
  const [fitted, setFitted] = useState<number | null>(null);
  const { height: windowH, width: windowW } = useWindowSize();
  // Beside the day panel in a small window a day is some 55 px wide: the title goes before the time, and
  // a task is added from the panel.
  const tight = windowW < (flush ? 700 : THREE_COLUMNS);
  const times = flush ? windowW / 7 >= TIME_FITS : !tight;
  const [gap, least] = flush ? [SHEET.gap, SHEET.least] : [BOTTOM_GAP, CELL_H];
  const cellH = wide ? (fitted ?? monthCellHeight(windowH, top, rows.length, least)) : CELL_H;
  // Measure where the grid ends and let the rows take what is left of the window.
  const measure = () =>
    box.current?.measureInWindow?.((_x: number, rawY: number, _w: number, rawH: number) => {
      const [y, h] = [rawY / pageZoom(), rawH / pageZoom()];
      setTop(Math.round(y));
      if (!wide || !h) return;
      const next = fitCellHeight(cellH, y + h, windowH, rows.length, gap, least);
      if (next !== cellH) setFitted(next);
    });
  const measureRef = useRef(measure);
  useEffect(() => {
    measureRef.current = measure;
  });
  useEffect(() => {
    measureRef.current();
  }, [windowH, rows.length, wide, above]);
  const barEvents = events.filter(isBarEvent);
  const weekendBg = t.dark ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.025)';

  const itemRow = (i: DayItem, day: string) => {
    if (i.kind === 'event') {
      const c = i.color ?? t.fill;
      return (
        <Pressable
          key={key(i)}
          accessibilityRole="button"
          accessibilityLabel={`${i.title}${i.time ? `, ${i.time}` : ''}`}
          onPress={() => onOpen(i)}
          style={[styles.line, tight && styles.lineTight]}
        >
          <View style={[styles.dot, { backgroundColor: c, marginHorizontal: 2 }]} />
          {i.time && times ? <Text style={[styles.lineTime, { color: t.ink }]}>{i.time}</Text> : null}
          <Text numberOfLines={1} style={[styles.lineText, { color: t.ink, flex: 1 }]}>
            {i.title}
          </Text>
        </Pressable>
      );
    }
    const done = i.task?.status === 'done';
    const overdue = !done && day < today;
    const state = done ? 'done' : overdue ? 'overdue' : 'open';
    return (
      <Pressable
        key={key(i)}
        accessibilityRole="button"
        accessibilityLabel={`${i.title}, task${done ? ', done' : overdue ? ', overdue' : ''}`}
        onPress={() => onOpen(i)}
        style={[styles.line, tight && styles.lineTight]}
      >
        <TaskMark state={state} color={overdue ? t.danger : t.mute} />
        {i.time && times ? <Text style={[styles.lineTime, { color: done ? t.mute : t.ink }]}>{i.time}</Text> : null}
        <Text
          numberOfLines={1}
          style={[
            styles.lineText,
            { color: done ? t.mute : overdue ? t.danger : t.ink, flex: 1 },
            done && { textDecorationLine: 'line-through', fontWeight: '400' },
          ]}
        >
          {i.title}
        </Text>
      </Pressable>
    );
  };

  return (
    <View ref={box} onLayout={() => measure()}>
      <View style={[styles.row, { paddingBottom: 4 }]}>
        {HEAD.map((h) => (
          <Text key={h} numberOfLines={1} style={[styles.head, { color: t.mute, paddingHorizontal: wide ? 10 : 2 }]}>
            {windowW < NARROW_TABLE ? h.slice(0, 2) : h}
          </Text>
        ))}
      </View>
      {rows.map(({ days }) => {
        const bars = wide ? weekBars(days, barEvents) : [];
        const lanes = bars.reduce((n, b) => Math.max(n, b.lane + 1), 0);
        const fit = Math.floor((cellH - 2 * PAD - HEAD_H - lanes * LANE_H) / LINE_H);
        return (
          <View key={days[0]} style={[styles.row, styles.days, { borderTopColor: t.line }]}>
            {days.map((day, col) => {
              const items = itemsOf(day);
              const holiday = holidayOn(day);
              const isToday = day === today;
              const outside = day.slice(0, 7) !== month;
              const lines = wide ? items.filter((i) => !(i.event && isBarEvent(i.event))) : [];
              const { lines: shown, more } = cellLines(lines, fit, day < today);
              return (
                <Pressable
                  key={day}
                  testID={`day-${day}`}
                  // On the PC a day holds buttons of its own, and a button may not hold buttons.
                  role={wide ? 'group' : 'button'}
                  accessibilityLabel={dayLabel(day, { today, holiday, count: items.length })}
                  accessibilityState={{ selected: day === selected }}
                  onPress={() => onPressDay(day)}
                  style={({ hovered }: { hovered?: boolean }) => [
                    styles.cell,
                    {
                      height: wide ? cellH : undefined,
                      minHeight: wide ? undefined : 52,
                      backgroundColor: col >= 5 ? weekendBg : 'transparent',
                    },
                    flush && col > 0 && { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: t.line },
                    // The frame sits inside the cell (padding shrinks by its width), so nothing moves.
                    day === selected
                      ? {
                          borderWidth: 2,
                          borderColor: t.fill,
                          borderLeftWidth: 2,
                          borderLeftColor: t.fill,
                          borderRadius: 8,
                          padding: PAD - 2,
                        }
                      : { padding: PAD },
                    hovered && { backgroundColor: t.glass2 },
                  ]}
                >
                  {({ hovered }: { hovered?: boolean }) => (
                    <>
                      <View style={[styles.cellHead, { height: wide ? HEAD_H : 20 }]}>
                        <View style={[styles.date, isToday && { backgroundColor: t.today }]}>
                          <Text
                            style={[
                              styles.dateText,
                              {
                                color: isToday ? t.onFill : holiday ? t.danger : outside ? t.mute : t.ink,
                                fontWeight: isToday ? '700' : '600',
                              },
                              isToday && opticalCentre(Number(day.slice(8))),
                            ]}
                          >
                            {Number(day.slice(8))}
                          </Text>
                        </View>
                        <View style={{ flex: 1 }} />
                        {wide && !tight && (!flush || hovered) && (
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Add task on ${dayLabel(day, { today: '', count: 0 })}`}
                            hitSlop={6}
                            onPress={() => onAddTask(day)}
                            style={styles.add}
                          >
                            <Text style={{ color: t.mute, fontSize: 15 }}>+</Text>
                          </Pressable>
                        )}
                        {wide && holiday && (
                          <Text numberOfLines={1} style={[styles.holiday, { color: t.danger }]}>
                            {holiday}
                          </Text>
                        )}
                      </View>
                      {wide ? (
                        <View style={{ marginTop: lanes * LANE_H, gap: 3 }}>
                          {shown.map((l) =>
                            l.kind === 'item' ? (
                              itemRow(l.item, day)
                            ) : (
                              <Text
                                key="tasks"
                                numberOfLines={1}
                                style={[styles.summary, { color: l.overdue ? t.danger : l.allDone ? DONE_ORANGE : t.mute }]}
                              >
                                {l.allDone ? '◎ tasks done' : `⊘ ${l.count} tasks${l.overdue ? ', overdue' : ''}`}
                              </Text>
                            ),
                          )}
                          {more > 0 && (
                            <View style={[styles.more, { backgroundColor: t.glass2 }]}>
                              <Text style={{ color: t.mute, fontSize: 11, fontWeight: '500' }}>{`+${more} more`}</Text>
                            </View>
                          )}
                        </View>
                      ) : (
                        items.length > 0 && (
                          <View testID={`day-${day}-dots`} style={styles.dots}>
                            {items.slice(0, 4).map((i) => (
                              <View
                                key={key(i)}
                                style={[styles.dot, { backgroundColor: i.kind === 'event' ? (i.color ?? t.fill) : t.mute }]}
                              />
                            ))}
                          </View>
                        )
                      )}
                    </>
                  )}
                </Pressable>
              );
            })}
            {bars.map((b) => {
              const c = b.event.color ?? t.fill;
              return (
                <View
                  key={`${b.event.calendarId}/${b.event.id}`}
                  pointerEvents="box-none"
                  style={[
                    styles.barWrap,
                    { top: PAD + HEAD_H + b.lane * LANE_H, left: `${(b.col / 7) * 100}%`, width: `${(b.span / 7) * 100}%` },
                  ]}
                >
                  <Pressable
                    testID={`bar-${b.event.id}`}
                    accessibilityRole="button"
                    accessibilityLabel={b.event.title}
                    onPress={() =>
                      onOpen({
                        kind: 'event',
                        id: b.event.id,
                        title: b.event.title,
                        time: null,
                        calendarId: b.event.calendarId,
                        event: b.event,
                      })
                    }
                    style={[styles.bar, { backgroundColor: tintFill(c, t.dark), borderLeftColor: c }]}
                  >
                    <Text numberOfLines={1} style={[styles.lineText, { color: t.ink }]}>
                      {b.event.title}
                    </Text>
                  </Pressable>
                </View>
              );
            })}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  head: { flex: 1, minWidth: 0, fontSize: 12, fontWeight: '600', paddingBottom: 2 },
  days: { position: 'relative', borderTopWidth: StyleSheet.hairlineWidth },
  cell: { flex: 1, overflow: 'hidden' },
  // A fixed circle with the line as tall as it; today's number gets the optical nudge (ui/opticalCentre).
  date: { width: 24, height: 24, borderRadius: 12, marginLeft: -4 },
  dateText: { width: 24, height: 24, lineHeight: 24, fontSize: 13, textAlign: 'center' },
  cellHead: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  holiday: { fontSize: 11, flexShrink: 1, maxWidth: '62%' },
  add: { width: 16, height: 18, alignItems: 'center', justifyContent: 'center' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 5, height: LINE_H - 3, paddingHorizontal: 2 },
  lineTight: { marginHorizontal: -4, paddingHorizontal: 1, gap: 2 },
  lineTime: { fontSize: 11, fontWeight: '500', opacity: 0.75 },
  lineText: { fontSize: 11, fontWeight: '600' },
  summary: { fontSize: 11, fontWeight: '600', height: LINE_H - 3, lineHeight: LINE_H - 3, paddingHorizontal: 4 },
  more: { alignSelf: 'flex-start', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 1 },
  dots: { flexDirection: 'row', gap: 2, marginTop: 4, flexWrap: 'wrap' },
  dot: { width: 6, height: 6, borderRadius: 3 },
  barWrap: { position: 'absolute', height: LANE_H - 3, paddingHorizontal: 6 },
  bar: { flex: 1, borderRadius: 4, borderLeftWidth: STRIP, paddingHorizontal: 5, justifyContent: 'center' },
});
