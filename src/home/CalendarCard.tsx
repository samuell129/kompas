// Home's calendar (spec 8.2): a Monday-first month with ISO week numbers, today in a red circle,
// started days in bold (no event marks: owner, 2026-12-14). Every tap goes through onOpen, with a route the
// caller pushes. Rows of 48 px: a finger's size, and on the PC the card ends near the pictures beside it.
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Href } from 'expo-router';
import { periodOf } from '../reviews/period';
import { monthGrid, parseKey } from '../days/dates';
import { dayStarted } from '../days/dayFields';
import { daysByKey } from '../days/habitStats';
import { useIndex } from '../data/useIndex';
import { ArrowButton } from '../ui/ArrowButton';
import { useTheme } from '../ui/appearance';
import { Button } from '../ui/controls';
import { GlassCard } from '../ui/glass';
import { holidayOn } from '../calendar/holidays';
import { opticalCentre } from '../ui/opticalCentre';
import { shrink } from '../ui/press';
import { SECTION_HEADING } from '../ui/heading';

const longDay = (key: string) =>
  parseKey(key).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '');

export function CalendarCard({ todayKey, onOpen }: { todayKey: string; onOpen: (href: Href) => void }) {
  const t = useTheme();
  const byKey = daysByKey(useIndex((ix) => ix.inFolder('days')));
  const today = parseKey(todayKey);
  const [ym, setYm] = useState({ y: today.getFullYear(), m: today.getMonth() });
  // A new day (midnight) moves the month with it when it was showing the one that held the old today.
  const [seenToday, setSeenToday] = useState(todayKey);
  if (seenToday !== todayKey) {
    setSeenToday(todayKey);
    const old = parseKey(seenToday);
    if (ym.y === old.getFullYear() && ym.m === old.getMonth()) setYm({ y: today.getFullYear(), m: today.getMonth() });
  }

  const rows = monthGrid(ym.y, ym.m);
  const monthName = new Date(ym.y, ym.m, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
  const move = (n: number) => {
    const d = new Date(ym.y, ym.m + n, 1);
    setYm({ y: d.getFullYear(), m: d.getMonth() });
  };

  return (
    <GlassCard>
      <View style={[styles.row, { marginBottom: t.space.md }]}>
        <Pressable
          accessibilityRole="button"
          onPress={() => onOpen(`/review/${ym.y}-${String(ym.m + 1).padStart(2, '0')}` as Href)}
          style={{ flex: 1 }}
        >
          <Text {...SECTION_HEADING} style={[t.type.section, { color: t.ink }]}>
            {monthName}
          </Text>
        </Pressable>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          <ArrowButton dir="left" label="Previous month" onPress={() => move(-1)} />
          <ArrowButton dir="right" label="Next month" onPress={() => move(1)} />
        </View>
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
                style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
                  styles.cell,
                  hovered && { backgroundColor: t.glass2, borderRadius: 10 },
                  shrink(pressed),
                ]}
              >
                <View style={[styles.dayDot, isToday && { backgroundColor: t.today }]}>
                  <Text
                    testID={holiday ? `home-day-${d}-holiday` : undefined}
                    style={[
                      styles.day,
                      { color: isToday ? t.onFill : outside ? t.mute : t.ink },
                      (started || isToday) && { fontWeight: '700' },
                      isToday && opticalCentre(Number(d.slice(8))),
                    ]}
                  >
                    {Number(d.slice(8))}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}

      <View style={[styles.row, { flexWrap: 'wrap', gap: t.space.sm, marginTop: t.space.md }]}>
        <Button label="Habit tracker" variant="secondary" style={{ flexGrow: 1 }} onPress={() => onOpen('/habits' as Href)} />
        <Button label="Daily note" variant="secondary" style={{ flexGrow: 1 }} onPress={() => onOpen(`/day/${todayKey}` as Href)} />
      </View>
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  cell: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 48, textAlign: 'center' },
  head: { minHeight: 28, fontSize: 12, fontWeight: '500', textAlign: 'center' },
  week: { fontSize: 11, fontWeight: '600' },
  dayDot: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  day: { fontSize: 16 },
});
