// Home's calendar (spec 8.2): a Monday-first month with ISO week numbers, today in a red circle,
// started days in bold, then the last seven days as small rings. Every tap goes through onOpen,
// with a route the caller pushes.
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Href } from 'expo-router';
import { periodOf } from '../reviews/period';
import { addDays, monthGrid, parseKey } from '../days/dates';
import { dayScore, dayStarted } from '../days/dayFields';
import { daysByKey, periodPercent } from '../days/habitStats';
import { useIndex } from '../data/useIndex';
import { useSharedSettings } from '../settings/useSharedSettings';
import { useTheme } from '../ui/appearance';
import { Button } from '../ui/controls';
import { GlassCard } from '../ui/glass';
import { HabitRing } from '../ui/HabitRing';
import { eventDays } from '../calendar/event';
import { monthsCovering, useMonthEvents } from '../calendar/EventsProvider';
import { holidayOn } from '../calendar/holidays';

const TODAY_RED = '#E30000';
const longDay = (key: string) =>
  parseKey(key).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '');
const later = (title: string, stage: number): Href => ({ pathname: '/later', params: { title, stage: String(stage) } }) as Href;

function Arrow({ label, glyph, onPress, disabled }: { label: string; glyph: string; onPress: () => void; disabled?: boolean }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [
        styles.arrow,
        { backgroundColor: t.glass2, borderColor: t.edge },
        (pressed || disabled) && { opacity: disabled ? 0.35 : 0.6 },
      ]}
    >
      <Text style={[styles.arrowGlyph, { color: t.ink }]}>{glyph}</Text>
    </Pressable>
  );
}

export function CalendarCard({ todayKey, onOpen }: { todayKey: string; onOpen: (href: Href) => void }) {
  const t = useTheme();
  const { habits } = useSharedSettings();
  const byKey = daysByKey(useIndex((ix) => ix.inFolder('days')));
  const today = parseKey(todayKey);
  const [ym, setYm] = useState({ y: today.getFullYear(), m: today.getMonth() });
  const [end, setEnd] = useState(todayKey);
  // A new day (midnight) moves the strip with it when it was showing the latest week.
  const [seenToday, setSeenToday] = useState(todayKey);
  if (seenToday !== todayKey) {
    setSeenToday(todayKey);
    if (end === seenToday) setEnd(todayKey);
    // ...and the month, when it was showing the month that held the old today.
    const old = parseKey(seenToday);
    if (ym.y === old.getFullYear() && ym.m === old.getMonth()) setYm({ y: today.getFullYear(), m: today.getMonth() });
  }

  const rows = monthGrid(ym.y, ym.m);
  const { events } = useMonthEvents(monthsCovering(rows[0].days[0], rows[rows.length - 1].days[6]));
  const eventDay = new Set(events.flatMap(eventDays));
  const monthName = new Date(ym.y, ym.m, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
  const move = (n: number) => {
    const d = new Date(ym.y, ym.m + n, 1);
    setYm({ y: d.getFullYear(), m: d.getMonth() });
  };
  const strip = Array.from({ length: 7 }, (_, i) => addDays(end, i - 6));
  const pct = periodPercent(strip, byKey, habits);

  return (
    <GlassCard>
      <View style={[styles.row, { marginBottom: t.space.md }]}>
        <Pressable accessibilityRole="button" onPress={() => onOpen(later('Month review', 4))} style={{ flex: 1 }}>
          <Text style={[t.type.section, { color: t.ink }]}>{monthName}</Text>
        </Pressable>
        <Arrow label="Previous month" glyph="‹" onPress={() => move(-1)} />
        <Arrow label="Next month" glyph="›" onPress={() => move(1)} />
      </View>

      <View style={styles.row}>
        {['Wk', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((h) => (
          <Text key={h} style={[styles.cell, styles.head, { color: t.mute }]}>
            {h}
          </Text>
        ))}
      </View>
      {rows.map((r) => (
        <View key={r.days[0]} style={styles.row}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Week ${r.week}`}
            onPress={() => onOpen(`/review/${periodOf('week', r.days[0]).key}` as Href)}
            style={styles.cell}
          >
            <Text style={[styles.week, { color: r.days.includes(todayKey) ? t.link : t.mute }]}>{r.week}</Text>
          </Pressable>
          {r.days.map((d) => {
            const outside = parseKey(d).getMonth() !== ym.m;
            const isToday = d === todayKey;
            const started = dayStarted(byKey.get(d) ?? null);
            const holiday = holidayOn(d);
            const label = `${longDay(d)}${isToday ? ', today' : outside ? ', other month' : ''}${holiday ? `, ${holiday}` : ''}`;
            return (
              <Pressable
                key={d}
                accessibilityRole="button"
                accessibilityLabel={label}
                onPress={() => onOpen(`/day/${d}` as Href)}
                style={({ pressed }) => [styles.cell, pressed && { opacity: 0.6 }]}
              >
                <View style={[styles.dayDot, isToday && { backgroundColor: TODAY_RED }]}>
                  <Text
                    testID={holiday ? `home-day-${d}-holiday` : undefined}
                    style={[
                      styles.day,
                      { color: isToday ? '#fff' : holiday ? t.danger : outside ? t.mute : started ? t.ink : t.mute },
                      (started || isToday) && { fontWeight: '700' },
                      outside && { opacity: 0.55 },
                    ]}
                  >
                    {Number(d.slice(8))}
                  </Text>
                </View>
                {eventDay.has(d) && <View testID={`home-day-${d}-events`} style={[styles.eventMark, { backgroundColor: t.fill }]} />}
              </Pressable>
            );
          })}
        </View>
      ))}

      <View style={[styles.row, { gap: t.space.sm, marginTop: t.space.md }]}>
        <Button label="Habit tracker" variant="secondary" style={{ flex: 1 }} onPress={() => onOpen('/habits' as Href)} />
        <Button label="Daily note" variant="secondary" style={{ flex: 1 }} onPress={() => onOpen(`/day/${todayKey}` as Href)} />
      </View>

      <View style={[styles.divider, { backgroundColor: t.line, marginVertical: t.space.md }]} />
      <View style={[styles.row, { gap: 4, marginBottom: t.space.sm }]}>
        <Text style={[t.type.small, { color: t.mute, flex: 1 }]}>Last 7 days</Text>
        <Text style={[t.type.small, { color: t.ink, fontWeight: '700', marginRight: 4 }]}>{pct === null ? '–' : `${pct}%`}</Text>
        <Arrow label="Previous week" glyph="‹" onPress={() => setEnd(addDays(end, -7))} />
        <Arrow
          label="Next week"
          glyph="›"
          onPress={() => setEnd(addDays(end, 7) > todayKey ? todayKey : addDays(end, 7))}
          disabled={end >= todayKey}
        />
      </View>
      <View style={styles.row}>
        {strip.map((d) => {
          const fields = byKey.get(d) ?? null;
          const s = dayScore(fields, habits);
          const shown = s.percent === null ? '–' : String(s.done);
          return (
            <Pressable
              key={d}
              accessibilityRole="button"
              accessibilityLabel={`${longDay(d)}: ${shown}`}
              onPress={() => onOpen(`/day/${d}` as Href)}
              style={styles.stripDay}
            >
              <Text style={[styles.head, { color: d === todayKey ? t.ink : t.mute }, d === todayKey && { fontWeight: '700' }]}>
                {parseKey(d).toLocaleDateString('en-GB', { weekday: 'short' })}
              </Text>
              <HabitRing habits={habits} fields={fields} size={30} stroke={4} />
              <Text style={[styles.head, { color: t.mute }, d === todayKey && { color: t.ink, fontWeight: '700' }]}>{shown}</Text>
            </Pressable>
          );
        })}
      </View>
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  cell: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 36, textAlign: 'center' },
  head: { fontSize: 12, fontWeight: '500', textAlign: 'center' },
  week: { fontSize: 11, fontWeight: '600' },
  dayDot: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  day: { fontSize: 15 },
  arrow: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 6,
  },
  arrowGlyph: { fontSize: 20, lineHeight: 22, fontWeight: '500' },
  divider: { height: StyleSheet.hairlineWidth },
  eventMark: { width: 4, height: 4, borderRadius: 2, marginTop: 1 },
  stripDay: { flex: 1, alignItems: 'center', gap: 3 },
});
