// Home's calendar (spec 8.2; Apple redesign, 24 Dec 2026): a Monday-first month, today in a blue circle, the week's number
// before each week. A day opens its daily note; the month's name and a week's number open their review. Every tap goes through onOpen, with a route the
// caller pushes. Rows of 48 px: a finger's size.
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Href } from 'expo-router';
import { monthGrid, parseKey } from '../days/dates';
import { useTheme } from '../ui/appearance';
import { Card } from '../ui/Card';
import { QuietButtons, RoundButton } from '../ui/phoneTop';
import { holidayOn } from '../calendar/holidays';
import { periodOf } from '../reviews/period';
import { opticalCentre } from '../ui/opticalCentre';
import { shrink } from '../ui/press';

const longDay = (key: string) =>
  parseKey(key).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '');

export function CalendarCard({ todayKey, onOpen }: { todayKey: string; onOpen: (href: Href) => void }) {
  const t = useTheme();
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
    <Card title="Calendar">
      <View style={[styles.row, { marginBottom: t.space.sm }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${monthName}, open its review`}
          onPress={() => onOpen(`/review/${ym.y}-${String(ym.m + 1).padStart(2, '0')}` as Href)}
          style={({ pressed }) => [styles.month, shrink(pressed)]}
        >
          <Text style={[styles.monthName, { color: t.ink }]}>{monthName}</Text>
        </Pressable>
        <QuietButtons.Provider value="column">
          <RoundButton label="Previous month" icon={['chevron_left', 'chevron.left']} onPress={() => move(-1)} />
          <RoundButton label="Next month" icon={['chevron_right', 'chevron.right']} onPress={() => move(1)} />
        </QuietButtons.Provider>
      </View>
      <View style={styles.row}>
        <View style={styles.week} />
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((h) => (
          <Text key={h} style={[styles.cell, styles.head, { color: t.mute }]}>
            {h}
          </Text>
        ))}
      </View>
      {rows.map((r) => (
        <View key={r.days[0]} style={styles.row}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Week ${r.week}, open its review`}
            onPress={() => onOpen(`/review/${periodOf('week', r.days[0]).key}` as Href)}
            style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
              styles.week,
              styles.weekTall,
              hovered && { backgroundColor: t.glass2, borderRadius: 12 },
              shrink(pressed),
            ]}
          >
            <Text style={[styles.weekNo, { color: t.mute }]}>{r.week}</Text>
          </Pressable>
          {r.days.map((d) => {
            const outside = parseKey(d).getMonth() !== ym.m;
            const isToday = d === todayKey;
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
                  hovered && { backgroundColor: t.glass2, borderRadius: 12 },
                  shrink(pressed),
                ]}
              >
                <View style={[styles.dayDot, isToday && { backgroundColor: t.today }]}>
                  <Text
                    testID={holiday ? `home-day-${d}-holiday` : undefined}
                    style={[
                      styles.day,
                      { color: isToday ? t.onFill : outside ? t.mute : t.ink },
                      isToday && { fontWeight: '700' },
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
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  month: { flex: 1, minHeight: 36, justifyContent: 'center' },
  monthName: { fontSize: 18, fontWeight: '700' },
  cell: { flex: 1, minWidth: 0, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  head: { fontSize: 12, textAlign: 'center', minHeight: 20 },
  dayDot: { width: 34, height: 34, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  day: { fontSize: 16, fontVariant: ['tabular-nums'] },
  // Partly in the card's edge, so the days keep their width on a phone.
  week: { width: 36, marginLeft: -12 },
  weekTall: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  weekNo: { fontSize: 12, fontVariant: ['tabular-nums'] },
});
