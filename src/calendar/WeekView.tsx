// The week (spec 8.10). Wide: an all-day row of bars over an hour grid with seven day columns,
// overlapping items side by side and a "now" line on today. Phone (owner's mockup 2026-12-14): a strip
// of the seven days, then a card per day like the day panel; tapping a day in the strip scrolls to it.
import { router, type Href } from 'expo-router';
import { useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../ui/Pressable';
import { useDayFields } from '../days/useDay';
import { useSharedSettings } from '../settings/useSharedSettings';
import { TaskRow } from '../tasks/TaskRow';
import { GlassCard } from '../ui/glass';
import { HabitRing } from '../ui/HabitRing';
import { TimedRows } from './DayPanel';
import { isoWeek, parseKey } from '../days/dates';
import { useTheme } from '../ui/useTheme';
import { withAlpha } from '../ui/controls';
import { DayTimeline, timelineRange } from './DayTimeline';
import { STRIP, tintFill } from './tint';
import type { CalEvent } from './event';
import { holidayOn } from './holidays';
import { isBarEvent, weekBars, type DayItem } from './layout';
import { SECTION_HEADING } from '../ui/heading';

const LANE_H = 24;
/** The week's hour height and label column (taller than a day's timeline, owner's mockup). */
const W_HOUR = 64;
const W_LABEL = 56;
const short = (day: string, withMonth: boolean, withYear: boolean) =>
  parseKey(day).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: withMonth ? 'short' : undefined,
    year: withYear ? 'numeric' : undefined,
  });
const weekday = (day: string) => parseKey(day).toLocaleDateString('en-GB', { weekday: 'short' });

/** "14 Dec – 20 Dec" (the week's subtitle). */
export const weekRange = (days: string[]) => `${short(days[0], true, false)} – ${short(days[6], true, false)}`;

/** "Week 50, 7–13 Dec 2026"; across months "Week 49, 30 Nov – 6 Dec 2026"; across years with both years. */
export function weekLabel(days: string[]): string {
  const [a, b] = [days[0], days[6]];
  const week = `Week ${isoWeek(parseKey(a))}, `;
  if (a.slice(0, 4) !== b.slice(0, 4)) return `${week}${short(a, true, true)} – ${short(b, true, true)}`;
  if (a.slice(0, 7) !== b.slice(0, 7)) return `${week}${short(a, true, false)} – ${short(b, true, true)}`;
  return `${week}${Number(a.slice(8))}–${short(b, true, true)}`;
}

export function WeekView({
  days,
  today,
  now,
  wide,
  events,
  itemsOf,
  onOpen,
  onPressDay,
  onReveal,
  areaName,
  areaColor,
}: {
  days: string[];
  today: string;
  now: Date;
  wide: boolean;
  /** The shown events (for the all-day bars). */
  events: CalEvent[];
  itemsOf: (day: string) => DayItem[];
  onOpen: (item: DayItem) => void;
  onPressDay: (day: string) => void;
  /** Phone: scroll the page so a day's card (at this y within the week) is in view. */
  onReveal?: (y: number) => void;
  /** The area a calendar belongs to (name and colour), for the phone's area pills. */
  areaName?: (calendarId: string) => string | undefined;
  areaColor?: (calendarId: string) => string | undefined;
}) {
  const t = useTheme();
  const cardY = useRef(new Map<string, number>());

  if (!wide) {
    return (
      <View style={{ gap: t.space.md }}>
        <GlassCard style={styles.strip}>
          {days.map((d) => (
            <Pressable
              key={d}
              testID={`strip-${d}`}
              accessibilityRole="button"
              accessibilityLabel={`${weekday(d)} ${Number(d.slice(8))}`}
              onPress={() => {
                onPressDay(d);
                const y = cardY.current.get(d);
                if (y !== undefined) onReveal?.(y);
              }}
              style={[styles.stripDay, d === today && { backgroundColor: t.today }]}
            >
              <Text style={{ color: d === today ? t.onFill : t.mute, fontSize: 11, fontWeight: '600' }}>{weekday(d)}</Text>
              <Text style={{ color: d === today ? t.onFill : holidayOn(d) ? t.danger : t.ink, fontSize: 17, fontWeight: '600' }}>
                {Number(d.slice(8))}
              </Text>
            </Pressable>
          ))}
        </GlassCard>
        {days.map((d) => (
          <View key={d} testID={`week-card-${d}`} onLayout={(e) => cardY.current.set(d, e.nativeEvent.layout.y)}>
            <PhoneDay
              day={d}
              isToday={d === today}
              items={itemsOf(d)}
              now={now}
              onOpen={onOpen}
              areaName={areaName}
              areaColor={areaColor}
            />
          </View>
        ))}
      </View>
    );
  }

  const bars = weekBars(days, events.filter(isBarEvent));
  const lanes = bars.reduce((n, b) => Math.max(n, b.lane + 1), 0);
  const columns = days.map((d) => ({ day: d, items: itemsOf(d).filter((i) => !(i.event && isBarEvent(i.event))) }));
  const ranges = columns.map((c) => timelineRange(c.day, c.items));
  const range = { from: Math.min(...ranges.map((r) => r.from)), to: Math.max(...ranges.map((r) => r.to)) };

  return (
    <View style={{ gap: 6 }}>
      <View style={[styles.row, { paddingLeft: W_LABEL }]}>
        {days.map((d) => {
          const isToday = d === today;
          return (
            <Pressable
              key={d}
              accessibilityRole="button"
              accessibilityLabel={d}
              onPress={() => onPressDay(d)}
              style={[styles.colHead, isToday && { borderColor: t.fill, backgroundColor: withAlpha(t.fill, t.dark ? 0.16 : 0.14) }]}
            >
              <Text style={{ color: t.mute, fontSize: 12, fontWeight: '600' }}>{weekday(d)}</Text>
              <Text style={{ color: isToday || holidayOn(d) ? t.danger : t.ink, fontSize: 17, fontWeight: '500' }}>
                {Number(d.slice(8))}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.row}>
        <Text style={[styles.allDayLabel, { color: t.mute }]}>All day</Text>
        <View testID="all-day-row" style={{ flex: 1, height: Math.max(lanes, 1) * LANE_H, position: 'relative' }}>
          {bars.map((b) => {
            const c = b.event.color ?? t.fill;
            return (
              <View
                key={`${b.event.calendarId}/${b.event.id}`}
                pointerEvents="box-none"
                style={[styles.barWrap, { top: b.lane * LANE_H, left: `${(b.col / 7) * 100}%`, width: `${(b.span / 7) * 100}%` }]}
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
                  <Text numberOfLines={1} style={[styles.barText, { color: t.ink }]}>
                    {b.event.title}
                  </Text>
                </Pressable>
              </View>
            );
          })}
        </View>
      </View>
      <View style={[styles.rule, { backgroundColor: t.line }]} />
      <View testID="week-grid" style={styles.row}>
        <View style={{ width: W_LABEL, height: (range.to - range.from) * W_HOUR + 8 }}>
          {Array.from({ length: range.to - range.from + 1 }, (_, k) => (
            <Text key={k} style={[styles.hour, { top: k * W_HOUR - 7, color: t.mute }]}>
              {`${String(range.from + k).padStart(2, '0')}:00`}
            </Text>
          ))}
        </View>
        {columns.map((c) => (
          <View key={c.day} testID={`week-col-${c.day}`} style={styles.col}>
            <DayTimeline
              day={c.day}
              items={c.items}
              now={now}
              onOpen={onOpen}
              range={range}
              labels={false}
              hourHeight={W_HOUR}
              highlight={c.day === today}
              testID={`week-timeline-${c.day}`}
            />
          </View>
        ))}
      </View>
    </View>
  );
}

/** A banner's right-hand words: All day, From its start on its first day, Until its end on its last. */
export function bannerLabel(i: DayItem): string {
  if (i.time === null) return 'All day';
  if (i.time !== '00:00') return `From ${i.time}`;
  if (i.end && i.end !== '24:00') return `Until ${i.end}`;
  return 'All day';
}

const longWeekday = (day: string) => parseKey(day).toLocaleDateString('en-GB', { weekday: 'long' });

/** One day on the phone (owner's mockup 2026-12-14): its name and date, banners, timed rows, due tasks. */
function PhoneDay({
  day,
  isToday,
  items,
  now,
  onOpen,
  areaName,
  areaColor,
}: {
  day: string;
  isToday: boolean;
  items: DayItem[];
  now: Date;
  onOpen: (item: DayItem) => void;
  areaName?: (calendarId: string) => string | undefined;
  areaColor?: (calendarId: string) => string | undefined;
}) {
  const t = useTheme();
  const holiday = holidayOn(day);
  const banners = items.filter((i) => i.kind === 'event' && (i.time === null || (i.event && isBarEvent(i.event))));
  const timed = items.filter((i) => i.time !== null && !banners.includes(i));
  const due = items.filter((i) => i.kind === 'task' && i.time === null);
  const nowAt = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  return (
    <GlassCard style={[{ gap: 14 }, isToday && { borderColor: t.danger, borderWidth: 2 }]}>
      <View style={styles.dayHead}>
        <Text {...SECTION_HEADING} style={[styles.dayName, { color: t.ink }]}>
          {isToday ? 'Today' : longWeekday(day)}
        </Text>
        <Text style={[styles.dayDate, { color: t.mute }]}>{short(day, true, false)}</Text>
        {holiday ? (
          <Text numberOfLines={1} style={[styles.dayDate, { color: t.danger, flexShrink: 1 }]}>
            {holiday}
          </Text>
        ) : null}
        <View style={{ flex: 1 }} />
        {isToday ? <TodayRing day={day} /> : null}
      </View>
      {banners.map((b) => {
        const c = b.color ?? t.fill;
        return (
          <Pressable
            key={`${b.calendarId}/${b.id}`}
            accessibilityRole="button"
            accessibilityLabel={`${b.title}, ${bannerLabel(b)}`}
            onPress={() => onOpen(b)}
            style={[styles.banner, { backgroundColor: tintFill(c, t.dark), borderLeftColor: c }]}
          >
            <Text numberOfLines={1} style={{ color: t.ink, fontSize: 17, fontWeight: '600', flex: 1 }}>
              {b.title}
            </Text>
            <Text style={{ color: t.mute, fontSize: 15 }}>{bannerLabel(b)}</Text>
          </Pressable>
        );
      })}
      {timed.length > 0 || isToday ? (
        <TimedRows
          items={timed}
          now={now}
          onOpen={onOpen}
          areaName={areaName}
          areaColor={areaColor}
          nowAt={isToday ? nowAt : undefined}
          large
        />
      ) : null}
      {due.map((i) => (
        <TaskRow key={i.id} task={i.task!} now={now} onOpen={() => onOpen(i)} />
      ))}
      {items.length === 0 && !isToday ? <Text style={{ color: t.mute, fontSize: 17 }}>Nothing planned.</Text> : null}
    </GlassCard>
  );
}

/** Today's habit ring, which opens the daily note. */
function TodayRing({ day }: { day: string }) {
  const { habits } = useSharedSettings();
  const fields = useDayFields(day);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Habits, open the daily note"
      hitSlop={8}
      onPress={() => router.push(`/day/${day}` as Href)}
    >
      <HabitRing habits={habits} day={day} fields={fields} size={30} stroke={4} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  strip: { flexDirection: 'row', justifyContent: 'space-between', gap: 4, padding: 8 },
  stripDay: { flex: 1, alignItems: 'center', gap: 2, paddingVertical: 8, borderRadius: 12, minHeight: 44 },
  dayHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  dayName: { fontSize: 22, fontWeight: '700', letterSpacing: -0.3 },
  dayDate: { fontSize: 16 },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 12,
    borderLeftWidth: STRIP,
    paddingHorizontal: 14,
    minHeight: 44,
  },
  colHead: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 6,
    marginHorizontal: 2,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  num: { minWidth: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  barWrap: { position: 'absolute', height: LANE_H - 4, paddingHorizontal: 3 },
  bar: { flex: 1, borderRadius: 5, borderLeftWidth: STRIP, paddingHorizontal: 6, justifyContent: 'center' },
  barText: { fontSize: 11, fontWeight: '600' },
  allDayLabel: { width: W_LABEL, fontSize: 11, fontWeight: '600', paddingTop: 3 },
  rule: { height: StyleSheet.hairlineWidth, marginLeft: W_LABEL },
  hour: { position: 'absolute', fontSize: 11 },
  col: { flex: 1 },
});
