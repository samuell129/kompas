// Home's habits (A3 Gallery, 22 Dec 2026): one table, a row for each habit with its last seven days, today's
// tick at the end. The arrows go to earlier weeks, which only show; a day's letter opens that day.
import { useState } from 'react';
import type { Href } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { useIndex } from '../data/useIndex';
import { addDays, parseKey } from '../days/dates';
import { activeHabits, countsOn, dayScore, habitKey, isDone } from '../days/dayFields';
import { daysByKey, periodPercent } from '../days/habitStats';
import { useDayWriter } from '../days/useDay';
import type { Habit } from '../settings/sharedSettings';
import { useSharedSettings } from '../settings/useSharedSettings';
import { useTheme } from '../ui/appearance';
import { ArrowButton } from '../ui/ArrowButton';
import { Card } from '../ui/Card';
import { HABIT_CHECK, TickCircle } from '../ui/HabitRows';
import { Pressable } from '../ui/Pressable';
import { rowPress } from '../ui/press';

const day = (key: string, o: Intl.DateTimeFormatOptions) => parseKey(key).toLocaleDateString('en-GB', o).replace(',', '');

export function HabitsHomeCard({ todayKey, onOpen }: { todayKey: string; onOpen: (href: Href) => void }) {
  const t = useTheme();
  const { habits } = useSharedSettings();
  const byKey = daysByKey(useIndex((ix) => ix.inFolder('days')));
  const writer = useDayWriter(todayKey);
  const [back, setBack] = useState(0); // weeks before this one
  const [width, setWidth] = useState(0);
  const end = addDays(todayKey, -7 * back);
  const days = Array.from({ length: 7 }, (_, i) => addDays(end, i - 6));
  const pct = periodPercent(days, byKey, habits);
  const s = dayScore(byKey.get(todayKey) ?? null, habits, todayKey);
  const short = { day: 'numeric', month: 'short' } as const;

  // No room for the names beside the days (large text on a phone): the name gets a line of its own.
  const stacked = width > 0 && width < 230;
  const cell = { width: width >= 400 ? 26 : width >= 300 ? 22 : 20 };
  const lastCell = stacked || width < 300 ? 30 : 36;

  const mark = (h: Habit, d: string, last: boolean) => {
    const fields = byKey.get(d) ?? null;
    const done = isDone(fields, h.id);
    return (
      <View key={d} style={[styles.cell, stacked ? styles.grow : last ? { width: lastCell } : cell]}>
        {last && !back ? (
          <TickCircle color={h.color} checked={done} size={26} check={HABIT_CHECK} />
        ) : countsOn(h, d, fields) ? (
          <View testID={`habit-${h.id}-${d}`} style={[styles.dot, { borderColor: done ? h.color : t.mute }, done && { backgroundColor: h.color }]} />
        ) : null}
      </View>
    );
  };

  return (
    <Card title="Habits" foldKey="home.habits" right={<Text style={{ color: t.mute, fontSize: 15 }}>{`${s.done} of ${s.total}`}</Text>}>
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        <View style={styles.head}>
          {!stacked && <View style={styles.grow} />}
          {days.map((d, i) => {
            const n = dayScore(byKey.get(d) ?? null, habits, d);
            const isToday = d === todayKey;
            return (
              <Pressable
                key={d}
                accessibilityRole="button"
                accessibilityLabel={`${day(d, { weekday: 'long', day: 'numeric', month: 'long' })}: ${n.percent === null ? 'no day file' : n.done}`}
                onPress={() => onOpen(`/day/${d}` as Href)}
                style={[styles.cell, styles.headCell, stacked ? styles.grow : i === 6 ? { width: lastCell } : cell]}
              >
                <Text style={[styles.letter, { color: isToday ? t.ink : t.mute }, isToday && { fontWeight: '700' }]}>
                  {day(d, { weekday: 'narrow' })}
                </Text>
              </Pressable>
            );
          })}
        </View>
        {activeHabits(habits).map((h) => {
          const checked = isDone(byKey.get(todayKey) ?? null, h.id);
          const body = (
            <>
              <View style={[styles.name, !stacked && styles.grow]}>
                <Text style={styles.icon}>{h.icon}</Text>
                <Text style={[t.type.body, { color: t.ink, flex: 1 }]} numberOfLines={3}>
                  {h.name}
                </Text>
              </View>
              <View style={styles.marks}>{days.map((d, i) => mark(h, d, i === 6))}</View>
            </>
          );
          const look = [styles.row, stacked && styles.stacked, { borderTopColor: t.line }];
          return back ? (
            <View key={h.id} style={look}>
              {body}
            </View>
          ) : (
            <Pressable
              key={h.id}
              accessibilityRole="checkbox"
              accessibilityLabel={h.name}
              accessibilityState={{ checked }}
              onPress={() => writer.set(habitKey(h.id), !checked)}
              style={({ pressed }) => [look, rowPress(pressed)]}
            >
              {body}
            </Pressable>
          );
        })}
        <View style={[styles.foot, { borderTopColor: t.line, paddingTop: t.space.sm }]}>
          <Text style={[t.type.small, { color: t.mute, flexShrink: 1 }]}>
            {back ? `${day(days[0], short)} to ${day(end, short)}` : 'Last 7 days'}
          </Text>
          {pct !== null && <Text style={[t.type.small, { color: t.ink, fontWeight: '700' }]}>{`${pct}%`}</Text>}
          <View style={styles.grow} />
          <ArrowButton dir="left" label="Previous week" onPress={() => setBack(back + 1)} />
          <ArrowButton dir="right" label="Next week" onPress={() => setBack(back - 1)} disabled={!back} />
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  head: { flexDirection: 'row', alignItems: 'center' },
  headCell: { minHeight: 32 },
  letter: { fontSize: 13, fontWeight: '500' },
  cell: { alignItems: 'center', justifyContent: 'center' },
  dot: { width: 11, height: 11, borderRadius: 6, borderWidth: 1.5 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 44, borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: 3 },
  stacked: { flexDirection: 'column', alignItems: 'stretch', gap: 6, paddingVertical: 8 },
  name: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingRight: 6 },
  icon: { fontSize: 18, width: 24, textAlign: 'center' },
  marks: { flexDirection: 'row', alignItems: 'center' },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 6, borderTopWidth: StyleSheet.hairlineWidth },
});
