// The month grid (spec 8.10): a week-number column, then Monday … Sunday. Wide windows show
// multi-day bars and up to three lines per day with "+N more"; the phone shows coloured dots.
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useIndex } from '../data/useIndex';
import { dayPath } from '../days/days';
import { useTheme } from '../ui/useTheme';
import type { CalEvent } from './event';
import { holidayOn } from './holidays';
import { weekBars, type DayItem } from './layout';

const LINES = 3;
const LANE_H = 16;
const WK_W = 28;
const HOLIDAY_H = 13;
const HEAD = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

/** An event drawn as a bar across days rather than as a line in a day. */
export const isBarEvent = (e: CalEvent) => e.allDay || e.start.slice(0, 10) !== e.end.slice(0, 10);

export function MonthView({
  rows,
  month,
  today,
  selected,
  wide,
  events,
  itemsOf,
  onPressDay,
  onAddTask,
  onOpen,
}: {
  rows: { week: number; days: string[] }[];
  /** "YYYY-MM": days outside it are dimmed. */
  month: string;
  today: string;
  selected: string;
  wide: boolean;
  /** The shown events (for the bars). */
  events: CalEvent[];
  itemsOf: (day: string) => DayItem[];
  onPressDay: (day: string) => void;
  onAddTask: (day: string) => void;
  onOpen: (item: DayItem) => void;
}) {
  const t = useTheme();
  const allDays = rows.flatMap((r) => r.days);
  const withFile = new Set(useIndex((ix) => allDays.filter((d) => ix.byPath(dayPath(d))).join(',')).split(','));
  const barEvents = events.filter(isBarEvent);

  return (
    <View style={{ gap: 2 }}>
      <View style={styles.row}>
        <Text style={[styles.wk, { color: t.mute }]}>Wk</Text>
        {HEAD.map((h) => (
          <Text key={h} style={[styles.head, { color: t.mute }]}>
            {h}
          </Text>
        ))}
      </View>
      {rows.map(({ week, days }) => {
        const bars = wide ? weekBars(days, barEvents) : [];
        const lanes = bars.reduce((n, b) => Math.max(n, b.lane + 1), 0);
        const holidayRow = wide && days.some((d) => holidayOn(d) !== null);
        return (
          <View key={days[0]} style={styles.row}>
            <Text accessibilityLabel={`Week ${week}`} style={[styles.wk, { color: t.mute, paddingTop: 6 }]}>
              {week}
            </Text>
            <View style={styles.days}>
              {days.map((day) => {
                const items = itemsOf(day);
                const lines = wide ? items.filter((i) => !(i.event && isBarEvent(i.event))) : [];
                const holiday = holidayOn(day);
                const isToday = day === today;
                return (
                  <Pressable
                    key={day}
                    testID={`day-${day}`}
                    accessibilityRole="button"
                    accessibilityLabel={day}
                    accessibilityState={{ selected: isToday }}
                    onPress={() => onPressDay(day)}
                    style={[
                      styles.cell,
                      { minHeight: wide ? 96 : 52, borderColor: day === selected ? t.fill : t.line },
                      day.slice(0, 7) !== month && { opacity: 0.45 },
                    ]}
                  >
                    <View style={styles.cellHead}>
                      <View style={[styles.num, isToday && { backgroundColor: t.fill }]}>
                        <Text style={{ color: isToday ? '#ffffff' : holiday ? t.danger : t.ink, fontSize: 12, fontWeight: '600' }}>
                          {Number(day.slice(8))}
                        </Text>
                      </View>
                      {withFile.has(day) && <View testID={`day-${day}-file`} style={[styles.fileDot, { backgroundColor: t.mute }]} />}
                      <View style={{ flex: 1 }} />
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Add task on ${day}`}
                        hitSlop={6}
                        onPress={() => onAddTask(day)}
                        style={styles.add}
                      >
                        <Text style={{ color: t.mute, fontSize: 14 }}>+</Text>
                      </Pressable>
                    </View>
                    {holidayRow && (
                      <Text numberOfLines={1} style={{ color: t.danger, fontSize: 10, height: HOLIDAY_H }}>
                        {holiday ?? ' '}
                      </Text>
                    )}
                    {wide ? (
                      <View style={{ marginTop: lanes * LANE_H, gap: 1 }}>
                        {lines.slice(0, LINES).map((i) => (
                          <Pressable key={`${i.kind}:${i.calendarId ?? ''}:${i.id}`} onPress={() => onOpen(i)} style={styles.line}>
                            <View
                              style={[
                                styles.lineDot,
                                i.kind === 'event' ? { backgroundColor: i.color ?? t.fill } : { borderColor: t.mute, borderWidth: 1 },
                              ]}
                            />
                            {i.time && <Text style={{ color: t.mute, fontSize: 10 }}>{i.time}</Text>}
                            <Text numberOfLines={1} style={{ color: t.ink, fontSize: 11, flex: 1 }}>
                              {i.title}
                            </Text>
                          </Pressable>
                        ))}
                        {lines.length > LINES && <Text style={{ color: t.mute, fontSize: 10 }}>{`+${lines.length - LINES} more`}</Text>}
                      </View>
                    ) : (
                      items.length > 0 && (
                        <View testID={`day-${day}-dots`} style={styles.dots}>
                          {items.slice(0, 4).map((i) => (
                            <View
                              key={`${i.kind}:${i.calendarId ?? ''}:${i.id}`}
                              style={[styles.dot, { backgroundColor: i.kind === 'event' ? (i.color ?? t.fill) : t.mute }]}
                            />
                          ))}
                        </View>
                      )
                    )}
                  </Pressable>
                );
              })}
              {bars.map((b) => (
                <Pressable
                  key={`${b.event.calendarId}/${b.event.id}`}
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
                  style={[
                    styles.bar,
                    {
                      top: 25 + (holidayRow ? HOLIDAY_H : 0) + b.lane * LANE_H,
                      left: `${(b.col / 7) * 100}%`,
                      width: `${(b.span / 7) * 100}%`,
                      backgroundColor: b.event.color ?? t.fill,
                    },
                  ]}
                >
                  <Text numberOfLines={1} style={styles.barText}>
                    {b.event.title}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  wk: { width: WK_W, fontSize: 10, textAlign: 'center' },
  head: { flex: 1, fontSize: 11, textAlign: 'center' },
  days: { flex: 1, flexDirection: 'row', position: 'relative' },
  cell: { flex: 1, borderWidth: StyleSheet.hairlineWidth, borderRadius: 6, margin: 1, padding: 3, overflow: 'hidden' },
  cellHead: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  num: { minWidth: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  fileDot: { width: 5, height: 5, borderRadius: 3 },
  add: { width: 18, height: 18, alignItems: 'center', justifyContent: 'center' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  lineDot: { width: 6, height: 6, borderRadius: 3 },
  dots: { flexDirection: 'row', gap: 2, marginTop: 4, flexWrap: 'wrap' },
  dot: { width: 6, height: 6, borderRadius: 3 },
  bar: { position: 'absolute', height: LANE_H - 2, borderRadius: 4, paddingHorizontal: 4, justifyContent: 'center' },
  barText: { color: '#ffffff', fontSize: 10, fontWeight: '600' },
});
