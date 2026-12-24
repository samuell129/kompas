// The week review's own part (spec 8.16; owner's mockup 2026-12-14): a habits × 7 days grid (a tick
// when done, a dashed circle when not, the day's "–" in the Per day row when it has no file), the
// Overview, the week's tasks and events.
import type { Href } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { longDay } from '../calendar/DayPanel';
import { dayKey, parseKey } from '../days/dates';
import { activeHabits, countsOn, dayScore, dayStarted, isDone } from '../days/dayFields';
import { daysByKey, periodPercent } from '../days/habitStats';
import { useIndex } from '../data/useIndex';
import type { Habit } from '../settings/sharedSettings';
import { useSharedSettings } from '../settings/useSharedSettings';
import { Card } from '../ui/Card';
import { withAlpha } from '../ui/controls';
import { HABIT_CHECK, TickCircle } from '../ui/HabitRows';
import { NARROW_TABLE } from '../ui/narrowTable';
import { useNow } from '../ui/useNow';
import { useTheme } from '../ui/useTheme';
import { useWindowSize } from '../ui/useWindowSize';
import type { Period } from './period';
import { Span } from '../ui/CardGrid';
import { Overview, PeriodEvents, PeriodTasks } from './ReviewParts';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** A habit's name for a narrow column: a long name gives way to its id ("Learn", "Family"). */
export const shortHabit = (h: Habit) => (h.name.length > 14 ? h.id.charAt(0).toUpperCase() + h.id.slice(1) : h.name);

/** An empty dashed circle: a habit not ticked (or a day not started). */
export function EmptyCircle({ size = 24 }: { size?: number }) {
  const t = useTheme();
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        borderWidth: 1.5,
        borderStyle: 'dashed',
        borderColor: withAlpha(t.mute, 0.45),
      }}
    />
  );
}

/** A day number; today's sits in a solid circle. */
export function DayNumber({ day, today, size = 15 }: { day: string; today: string; size?: number }) {
  const t = useTheme();
  const on = day === today;
  return (
    <View style={[styles.num, on && { backgroundColor: t.ink }]}>
      <Text style={{ color: on ? t.onInk : t.ink, fontSize: size, fontWeight: '700' }}>{parseKey(day).getDate()}</Text>
    </View>
  );
}

export function WeekBody({ period: p, onOpen }: { period: Period; onOpen: (href: Href) => void }) {
  const t = useTheme();
  const today = dayKey(useNow(60_000));
  const narrow = useWindowSize().width < NARROW_TABLE;
  const { habits: all } = useSharedSettings();
  const habits = activeHabits(all);
  const byKey = daysByKey(useIndex((ix) => ix.inFolder('days')));
  const percent = periodPercent(p.days, byKey, all);
  const started = p.days.filter((d) => dayStarted(byKey.get(d) ?? null)).length;

  return (
    <>
      <Span s={8}>
        <Card title="Habits" style={{ flex: 1 }} right={<Text style={{ color: t.onWall2, fontSize: 14 }}>{`${started} of 7 days`}</Text>}>
          <View style={styles.row}>
            {!narrow && <View style={styles.name} />}
            {p.days.map((d, i) => (
              <View key={d} style={styles.cell}>
                <Text style={{ color: t.mute, fontSize: 11 }}>{WEEKDAYS[i]}</Text>
                <DayNumber day={d} today={today} />
              </View>
            ))}
            {!narrow && <View style={styles.count} />}
          </View>
          {habits.map((h) => {
            const of = p.days.filter((d) => countsOn(h, d, byKey.get(d) ?? null)).length;
            const count = p.days.filter((d) => isDone(byKey.get(d) ?? null, h.id)).length;
            const name = (
              <View testID="week-habit-name" style={[styles.name, styles.row, { gap: 7 }]}>
                <View style={[styles.dot, { backgroundColor: h.color }]} />
                <Text numberOfLines={1} style={{ color: t.ink, fontSize: 13, flexShrink: 1 }}>
                  {shortHabit(h)}
                </Text>
              </View>
            );
            const total = <Text style={[styles.count, { color: t.ink, fontSize: 12 }]}>{of ? `${count}/${of}` : '–'}</Text>;
            const cells = p.days.map((d) => {
              const fields = byKey.get(d) ?? null;
              const on = dayStarted(fields);
              const done = isDone(fields, h.id);
              return (
                <View
                  key={d}
                  accessible
                  role="img"
                  accessibilityLabel={`${h.name}, ${longDay(d)}: ${!countsOn(h, d, fields) ? 'not added yet' : !on ? 'no day file' : done ? 'done' : 'not done'}`}
                  style={styles.cell}
                >
                  {done ? <TickCircle color={h.color} checked size={24} check={HABIT_CHECK} /> : <EmptyCircle />}
                </View>
              );
            });
            return narrow ? (
              <View key={h.id} style={{ paddingTop: 8, gap: 4 }}>
                <View style={[styles.row, { justifyContent: 'space-between' }]}>
                  {name}
                  {total}
                </View>
                <View style={styles.row}>{cells}</View>
              </View>
            ) : (
              <View key={h.id} style={[styles.row, { minHeight: 30 }]}>
                {name}
                {cells}
                {total}
              </View>
            );
          })}
          {narrow && <Text style={[styles.perDay, { color: t.mute, fontSize: 13, borderTopColor: t.line }]}>Per day</Text>}
          <View style={[styles.row, !narrow && [styles.perDay, { borderTopColor: t.line }]]}>
            {!narrow && <Text style={[styles.name, { color: t.mute, fontSize: 13 }]}>Per day</Text>}
            {p.days.map((d) => {
              const s = dayScore(byKey.get(d) ?? null, all, d);
              return (
                <Text key={d} style={[styles.cell, { color: t.mute, fontSize: 12, textAlign: 'center' }]}>
                  {s.percent === null ? '–' : `${s.done}/${s.total}`}
                </Text>
              );
            })}
            {!narrow && <View style={styles.count} />}
          </View>
        </Card>
      </Span>
      <Span s={4}>
        <Overview period={p} percent={percent} />
      </Span>
      <Span s={6}>
        <PeriodTasks period={p} onOpen={onOpen} />
      </Span>
      <Span s={6}>
        <PeriodEvents period={p} onOpen={onOpen} />
      </Span>
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  // The name gives way first so the seven day columns fit a phone (owner, 2026-12-14).
  name: { flexBasis: 120, flexShrink: 1, minWidth: 64, paddingRight: 8 },
  cell: { flex: 1, minWidth: 26, alignItems: 'center', justifyContent: 'center', gap: 2 },
  count: { width: 34, textAlign: 'right' },
  dot: { width: 7, height: 7, borderRadius: 4 },
  num: { minWidth: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 },
  perDay: { borderTopWidth: StyleSheet.hairlineWidth, marginTop: 8, paddingTop: 10 },
});
