// The month review's own part (spec 8.16): a habit calendar (a ring per started day, "–" for the
// rest), the month's percent, its weeks (with their percent and whether their review is written),
// and its tasks.
import type { Href } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { longDay } from '../calendar/DayPanel';
import { monthGrid, parseKey } from '../days/dates';
import { dayScore, dayStarted } from '../days/dayFields';
import { daysByKey, periodPercent } from '../days/habitStats';
import { useIndex } from '../data/useIndex';
import { useSharedSettings } from '../settings/useSharedSettings';
import { Card } from '../ui/Card';
import { Span } from '../ui/CardGrid';
import { HabitRing } from '../ui/HabitRing';
import { useTheme } from '../ui/useTheme';
import { weeksOf, type Period } from './period';
import { Overview, PeriodTasks } from './ReviewParts';
import { reviewWritten } from './reviews';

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
  const { habits } = useSharedSettings();
  const byKey = daysByKey(useIndex((ix) => ix.inFolder('days')));
  const reviews = useReviewsByKey();
  const d0 = parseKey(p.start);
  const rows = monthGrid(d0.getFullYear(), d0.getMonth());
  const started = p.days.filter((d) => dayStarted(byKey.get(d) ?? null)).length;

  return (
    <>
      <Span s={7}>
        <Card title="Habits" right={<Text style={[t.type.small, { color: t.mute }]}>{`${started} of ${p.days.length} days started`}</Text>}>
          <View style={styles.row}>
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((h) => (
              <Text key={h} style={[styles.cell, t.type.small, { color: t.mute, textAlign: 'center' }]}>
                {h}
              </Text>
            ))}
          </View>
          {rows.map((r) => (
            <View key={r.days[0]} style={styles.row}>
              {r.days.map((d) => {
                if (d < p.start || d > p.end) return <View key={d} style={styles.cell} />;
                const fields = byKey.get(d) ?? null;
                const pct = dayScore(fields, habits).percent;
                return (
                  <Pressable
                    key={d}
                    accessibilityRole="button"
                    accessibilityLabel={`${longDay(d)}: ${pct === null ? 'no day file' : `${pct} %`}`}
                    onPress={() => onOpen(`/day/${d}` as Href)}
                    style={styles.cell}
                  >
                    {pct === null ? (
                      <Text style={[t.type.small, { color: t.mute }]}>{`${parseKey(d).getDate()} –`}</Text>
                    ) : (
                      <HabitRing habits={habits} fields={fields} size={30} stroke={4} />
                    )}
                  </Pressable>
                );
              })}
            </View>
          ))}
        </Card>
      </Span>
      <Span s={5}>
        <View style={{ gap: 14 }}>
          <Overview period={p} percent={periodPercent(p.days, byKey, habits)} />
          <Card title="Weeks">
            {weeksOf(p).map((w) => {
              const pct = periodPercent(w.days, byKey, habits);
              return (
                <View key={w.key} testID={`week-row-${w.key}`}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Open ${w.label}`}
                    onPress={() => onOpen(`/review/${w.key}` as Href)}
                    style={({ pressed }) => [styles.week, pressed && { opacity: 0.6 }]}
                  >
                    <Text style={[t.type.body, { color: t.ink, flex: 1 }]}>{w.label.split(' · ')[0]}</Text>
                    {reviewWritten(reviews.get(w.key) ?? null) && <Text style={[t.type.small, { color: t.link }]}>review written</Text>}
                    <Text style={[t.type.body, { color: t.mute, width: 56, textAlign: 'right' }]}>{pct === null ? '–' : `${pct} %`}</Text>
                  </Pressable>
                </View>
              );
            })}
          </Card>
        </View>
      </Span>

      <Span s={7}>
        <PeriodTasks period={p} onOpen={onOpen} />
      </Span>
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  cell: { flex: 1, height: 40, alignItems: 'center', justifyContent: 'center' },
  week: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 40 },
});
