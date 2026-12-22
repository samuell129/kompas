// The journal archive (spec 8.8): Today, This week and This month; four numbers as tiles and the last
// started days as tiles, two to a row (each with its ring, the verse and how many habits and journal
// questions were done); the last 8 weeks and 6
// months with their habit percent and whether their review is written.
import type { Href } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../ui/Pressable';
import { longDay } from '../calendar/DayPanel';
import { addDays, dayKey } from '../days/dates';
import { dayScore, dayStarted } from '../days/dayFields';
import { daysByKey, periodPercent } from '../days/habitStats';
import { useIndex } from '../data/useIndex';
import { periodOf, shiftPeriod, type Period } from '../reviews/period';
import { reviewWritten } from '../reviews/reviews';
import { useReviewsByKey } from '../reviews/MonthBody';
import { useSharedSettings } from '../settings/useSharedSettings';
import { Card } from '../ui/Card';
import { CardGrid, Span } from '../ui/CardGrid';
import { HabitRing } from '../ui/HabitRing';
import { useNow } from '../ui/useNow';
import { useTheme } from '../ui/useTheme';
import { dayStreak, journalAnswered } from './areaStats';
import { QuickTiles, Stat } from './hubTiles';
import { PAGE_MAX } from '@/src/ui/pageWidth';
import { PageScroll } from '../ui/PageScroll';
import { rowPress } from '../ui/press';

/** Written days listed until Show all (owner's mockup 2026-12-14). */
const DAYS_SHOWN = 10;
const back = (p: Period, n: number) => Array.from({ length: n }, (_, i) => shiftPeriod(p, -i));

export function JournalScreen({ onOpen }: { onOpen: (href: Href) => void }) {
  const t = useTheme();
  const now = useNow(60_000);
  const today = dayKey(now);
  const { habits, journalQuestions } = useSharedSettings();
  const byKey = daysByKey(useIndex((ix) => ix.inFolder('days')));
  const reviews = useReviewsByKey();
  const [all, setAll] = useState(false);

  const started = [...byKey.keys()].filter((k) => k <= today && dayStarted(byKey.get(k) ?? null)).sort((a, b) => b.localeCompare(a));
  const days = all ? started : started.slice(0, DAYS_SHOWN);
  const week = periodOf('week', today);
  const month = periodOf('month', today);
  const pct30 = periodPercent(
    Array.from({ length: 30 }, (_, i) => addDays(today, i - 29)),
    byKey,
    habits,
  );
  const withJournal = started.filter((d) => journalAnswered(byKey.get(d) ?? null, journalQuestions) > 0).length;
  const verses = started.filter((d) => typeof byKey.get(d)?.verse === 'string' && String(byKey.get(d)?.verse).trim()).length;

  const periodRow = (p: Period, prefix: string, label: string) => {
    const pct = periodPercent(p.days, byKey, habits);
    return (
      <Pressable
        key={p.key}
        testID={`${prefix}-${p.key}`}
        accessibilityRole="button"
        accessibilityLabel={`Open ${p.label}`}
        onPress={() => onOpen(`/review/${p.key}` as Href)}
        style={({ pressed }) => [styles.row, { gap: t.space.sm }, rowPress(pressed)]}
      >
        <Text style={[t.type.body, { color: t.ink, width: 120 }]}>{label}</Text>
        <View style={[styles.track, { backgroundColor: t.line, borderRadius: t.radii.pill }]}>
          {pct !== null && (
            <View style={{ width: `${Math.max(pct, 2)}%`, height: '100%', backgroundColor: t.fill, borderRadius: t.radii.pill }} />
          )}
        </View>
        <Text style={[t.type.small, { color: t.mute, width: 44, textAlign: 'right' }]}>{pct === null ? '–' : `${pct} %`}</Text>
        {reviewWritten(reviews.get(p.key) ?? null) ? (
          <Text style={[t.type.small, { color: t.link, width: 100 }]}>review written</Text>
        ) : (
          <View style={{ width: 100 }} />
        )}
      </Pressable>
    );
  };

  return (
    <PageScroll contentContainerStyle={[styles.content, { gap: t.space.md }]}>
      <QuickTiles
        onOpen={onOpen}
        tiles={[
          { label: 'Daily note', value: longDay(today), href: `/day/${today}` },
          { label: 'This week', value: week.label.split(', ')[0], href: `/review/${week.key}` },
          { label: 'This month', value: month.label, href: `/review/${month.key}` },
        ]}
      />

      <CardGrid>
        <Span s={7}>
          <Card title="Days" style={{ flex: 1 }} right={<Text style={[t.type.small, { color: t.mute }]}>{String(started.length)}</Text>}>
            {/* Four numbers as equal tiles, then the days two to a row (owner, 2026-12-14: no empty card). */}
            <View style={[styles.grid, { marginBottom: t.space.md }]}>
              {[
                { value: String(dayStreak(byKey, today)), label: 'day streak' },
                ...(pct30 === null ? [] : [{ value: `${pct30} %`, label: 'habits, 30 days' }]),
                { value: String(withJournal), label: 'days with journal' },
                { value: String(verses), label: 'verses' },
              ].map((x) => (
                <View key={x.label} style={[styles.statTile, { backgroundColor: t.glass2, borderColor: t.line }]}>
                  <Stat value={x.value} label={x.label} />
                </View>
              ))}
            </View>
            <View testID="journal-days" style={{ flex: 1 }}>
              {started.length === 0 && <Text style={[t.type.small, { color: t.mute }]}>No days written yet</Text>}
              {days.map((d, i) => {
                const fields = byKey.get(d) ?? null;
                const score = dayScore(fields, habits, d);
                const verse = typeof fields?.verse === 'string' ? fields.verse.trim() : '';
                return (
                  <Pressable
                    key={d}
                    accessibilityRole="button"
                    accessibilityLabel={`Open ${longDay(d)}`}
                    onPress={() => onOpen(`/day/${d}` as Href)}
                    style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
                      styles.dayRow,
                      { borderTopColor: t.line, borderTopWidth: i === 0 ? 0 : StyleSheet.hairlineWidth },
                      hovered && { backgroundColor: t.glass2 },
                      rowPress(pressed),
                    ]}
                  >
                    <HabitRing habits={habits} day={d} fields={fields} size={36} stroke={4} />
                    <View style={{ flex: 1, gap: 2, minWidth: 0 }}>
                      <View style={[styles.row, { minHeight: 0, gap: 8 }]}>
                        <Text numberOfLines={1} style={[t.type.body, { color: t.ink, fontWeight: '600', flexShrink: 1 }]}>
                          {longDay(d)}
                        </Text>
                        {d === today && (
                          <View style={[styles.pill, { backgroundColor: t.today }]}>
                            <Text style={{ color: t.onFill, fontSize: 12, fontWeight: '700' }}>Today</Text>
                          </View>
                        )}
                      </View>
                      <Text numberOfLines={1} style={[t.type.small, { color: t.mute }]}>
                        {verse || 'No verse'}
                      </Text>
                    </View>
                    <Text style={[t.type.small, { color: t.mute }]}>
                      {`${score.done}/${score.total}, ${journalAnswered(fields, journalQuestions)}/${journalQuestions.length} journal`}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            {!all && started.length > DAYS_SHOWN && (
              <Pressable
                accessibilityRole="button"
                onPress={() => setAll(true)}
                hitSlop={8}
                style={{ marginTop: t.space.sm, alignSelf: 'flex-start' }}
              >
                <Text style={{ color: t.link, fontSize: 15, fontWeight: '600' }}>{`Show all ${started.length} days`}</Text>
              </Pressable>
            )}
          </Card>
        </Span>

        <Span s={5}>
          <View style={{ gap: 14, flex: 1 }}>
            <Card title="Weeks">{back(week, 8).map((w) => periodRow(w, 'journal-week', w.label.split(', ')[0]))}</Card>
            <Card title="Months" style={{ flex: 1 }}>
              {back(month, 6).map((m) => periodRow(m, 'journal-month', m.label))}
            </Card>
          </View>
        </Span>
      </CardGrid>
    </PageScroll>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 120, maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center' },
  buttons: { flexDirection: 'row', flexWrap: 'wrap' },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 40 },
  track: { flex: 1, height: 10, overflow: 'hidden', minWidth: 60 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignContent: 'flex-start' },
  statTile: { flexGrow: 1, flexBasis: 120, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, padding: 12 },
  dayRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 50, paddingVertical: 6 },
  pill: { borderRadius: 999, paddingHorizontal: 7, paddingVertical: 1 },
});
