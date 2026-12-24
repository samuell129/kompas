// The month review's own part (spec 8.16; owner's mockup 2026-12-14): a habit calendar (the day's
// number over its ring, a dashed circle for a day with no file), the Overview with a bar per habit,
// the month's weeks (percent bar, whether their review is written), and its tasks.
import type { Href } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { longDay } from '../calendar/DayPanel';
import { dayKey, monthGrid, parseKey } from '../days/dates';
import { activeHabits, countsOn, dayScore, dayStarted, isDone } from '../days/dayFields';
import { daysByKey, periodPercent } from '../days/habitStats';
import { useIndex } from '../data/useIndex';
import { useSharedSettings } from '../settings/useSharedSettings';
import { Card } from '../ui/Card';
import { Span } from '../ui/CardGrid';
import { HabitRing } from '../ui/HabitRing';
import { useTheme } from '../ui/useTheme';
import { weeksOf, type Period } from './period';
import { HABIT_GREEN, Overview, PeriodTasks, type HabitBar } from './ReviewParts';
import { DayNumber, EmptyCircle, shortHabit } from './WeekBody';
import { useNow } from '../ui/useNow';
import { reviewWritten } from './reviews';
import { rowPress } from '../ui/press';

/** Each review file's fields by period key. */
export function useReviewsByKey(): Map<string, Record<string, unknown>> {
  const entries = useIndex((ix) => ix.inFolder('reviews'));
  const map = new Map<string, Record<string, unknown>>();
  for (const e of entries) {
    const m = /^reviews\/(.+)\.md$/i.exec(e.path);
    if (m) map.set(m[1], e.fields);
  }
  return map;
}

export function MonthBody({ period: p, onOpen }: { period: Period; onOpen: (href: Href) => void }) {
  const t = useTheme();
  const today = dayKey(useNow(60_000));
  const { habits } = useSharedSettings();
  const byKey = daysByKey(useIndex((ix) => ix.inFolder('days')));
  const reviews = useReviewsByKey();
  const d0 = parseKey(p.start);
  const rows = monthGrid(d0.getFullYear(), d0.getMonth());
  const startedDays = p.days.filter((d) => dayStarted(byKey.get(d) ?? null));
  const percent = periodPercent(p.days, byKey, habits);
  const bars: HabitBar[] = activeHabits(habits).map((h) => ({
    id: h.id,
    name: shortHabit(h),
    color: h.color,
    done: startedDays.filter((d) => isDone(byKey.get(d) ?? null, h.id)).length,
    of: startedDays.filter((d) => countsOn(h, d, byKey.get(d) ?? null)).length,
  }));
  const weeks = weeksOf(p);

  return (
    <>
      <Span s={7}>
        <Card
          title="Habits"
          style={{ flex: 1 }}
          right={
            <Text style={{ color: t.onWall2, fontSize: 14 }}>
              {percent === null ? 'No day started' : `${percent}% of ${startedDays.length} days`}
            </Text>
          }
        >
          <View style={styles.row}>
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((h) => (
              <Text key={h} style={[styles.cell, { color: t.mute, fontSize: 12, textAlign: 'center', height: 22 }]}>
                {h}
              </Text>
            ))}
          </View>
          {rows.map((r) => (
            <View key={r.days[0]} style={styles.row}>
              {r.days.map((d) => {
                if (d < p.start || d > p.end) return <View key={d} style={styles.cell} />;
                const fields = byKey.get(d) ?? null;
                const pct = dayScore(fields, habits, d).percent;
                return (
                  <Pressable
                    key={d}
                    accessibilityRole="button"
                    accessibilityLabel={`${longDay(d)}: ${pct === null ? 'no day file' : `${pct} %`}`}
                    onPress={() => onOpen(`/day/${d}` as Href)}
                    style={styles.cell}
                  >
                    <DayNumber day={d} today={today} size={11} />
                    {pct === null ? (
                      <EmptyCircle size={28} />
                    ) : (
                      <HabitRing habits={habits} day={d} fields={fields} size={28} stroke={3.5} />
                    )}
                  </Pressable>
                );
              })}
            </View>
          ))}
        </Card>
      </Span>
      <Span s={5}>
        <Overview period={p} percent={percent} bars={bars} />
      </Span>

      <Span s={5}>
        <Card title="Weeks" style={{ flex: 1 }} right={<Text style={{ color: t.onWall2, fontSize: 14 }}>{String(weeks.length)}</Text>}>
          {weeks.map((w) => {
            const pct = periodPercent(w.days, byKey, habits);
            const written = reviewWritten(reviews.get(w.key) ?? null);
            const label = `${w.label.split(', ')[0]}, ${shortDay(w.start)} – ${shortDay(w.end)}`;
            return (
              <View key={w.key} testID={`week-row-${w.key}`}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Open ${w.label}`}
                  onPress={() => onOpen(`/review/${w.key}` as Href)}
                  style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
                    styles.week,
                    { borderTopColor: t.line },
                    hovered && { backgroundColor: t.glass2 },
                    rowPress(pressed),
                  ]}
                >
                  <View style={[styles.dot, { backgroundColor: w.start <= today ? HABIT_GREEN : t.line }]} />
                  <Text numberOfLines={1} style={{ color: t.ink, fontSize: 14, flex: 1 }}>
                    {label}
                  </Text>
                  {written && <Text style={{ color: t.link, fontSize: 12 }}>review written</Text>}
                  <View style={[styles.track, { backgroundColor: t.line }]}>
                    <View style={{ width: `${pct ?? 0}%`, height: '100%', borderRadius: 3, backgroundColor: HABIT_GREEN }} />
                  </View>
                  <Text style={{ color: t.mute, fontSize: 12, width: 38, textAlign: 'right' }}>{pct === null ? '–' : `${pct}%`}</Text>
                </Pressable>
              </View>
            );
          })}
        </Card>
      </Span>
      <Span s={7}>
        <PeriodTasks period={p} onOpen={onOpen} />
      </Span>
    </>
  );
}

const shortDay = (d: string) => parseKey(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  cell: { flex: 1, minHeight: 56, alignItems: 'center', justifyContent: 'center', gap: 2 },
  week: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 38, borderTopWidth: StyleSheet.hairlineWidth },
  dot: { width: 8, height: 8, borderRadius: 4 },
  track: { width: 70, height: 6, borderRadius: 3, overflow: 'hidden' },
});
