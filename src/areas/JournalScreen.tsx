// The journal archive (spec 8.8): Today, This week and This month; the last started days (each with
// its ring, the verse and how many habits and journal questions were done); the last 8 weeks and 6
// months with their habit percent and whether their review is written.
import type { Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { longDay } from '../calendar/DayPanel';
import { dayKey } from '../days/dates';
import { dayScore, dayStarted } from '../days/dayFields';
import { daysByKey, periodPercent } from '../days/habitStats';
import { useIndex } from '../data/useIndex';
import { periodOf, shiftPeriod, type Period } from '../reviews/period';
import { reviewWritten } from '../reviews/reviews';
import { useReviewsByKey } from '../reviews/MonthBody';
import { useSharedSettings } from '../settings/useSharedSettings';
import { Card } from '../ui/Card';
import { Button } from '../ui/controls';
import { HabitRing } from '../ui/HabitRing';
import { useNow } from '../ui/useNow';
import { useTheme } from '../ui/useTheme';
import { journalAnswered } from './areaStats';

const VERSE_CHARS = 60;
const back = (p: Period, n: number) => Array.from({ length: n }, (_, i) => shiftPeriod(p, -i));
const cut = (s: string) => (s.length > VERSE_CHARS ? `${s.slice(0, VERSE_CHARS).trimEnd()}…` : s);

export function JournalScreen({ onOpen }: { onOpen: (href: Href) => void }) {
  const t = useTheme();
  const now = useNow(60_000);
  const today = dayKey(now);
  const { habits, journalQuestions } = useSharedSettings();
  const byKey = daysByKey(useIndex((ix) => ix.inFolder('days')));
  const reviews = useReviewsByKey();
  const [all, setAll] = useState(false);

  const started = [...byKey.keys()].filter((k) => k <= today && dayStarted(byKey.get(k) ?? null)).sort((a, b) => b.localeCompare(a));
  const days = all ? started : started.slice(0, 10);
  const week = periodOf('week', today);
  const month = periodOf('month', today);

  const periodRow = (p: Period, prefix: string, label: string) => {
    const pct = periodPercent(p.days, byKey, habits);
    return (
      <Pressable
        key={p.key}
        testID={`${prefix}-${p.key}`}
        accessibilityRole="button"
        accessibilityLabel={`Open ${p.label}`}
        onPress={() => onOpen(`/review/${p.key}` as Href)}
        style={({ pressed }) => [styles.row, { gap: t.space.sm }, pressed && { opacity: 0.6 }]}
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
    <ScrollView contentContainerStyle={[styles.content, { gap: t.space.md }]}>
      <View style={[styles.buttons, { gap: t.space.sm }]}>
        <Button label="Today" onPress={() => onOpen(`/day/${today}` as Href)} />
        <Button label="This week" variant="secondary" onPress={() => onOpen(`/review/${week.key}` as Href)} />
        <Button label="This month" variant="secondary" onPress={() => onOpen(`/review/${month.key}` as Href)} />
      </View>

      <Card title="Days">
        <View testID="journal-days" style={{ gap: 4 }}>
          {started.length === 0 && <Text style={[t.type.small, { color: t.mute }]}>No days written yet</Text>}
          {days.map((d) => {
            const fields = byKey.get(d) ?? null;
            const score = dayScore(fields, habits);
            const verse = typeof fields?.verse === 'string' ? fields.verse.trim() : '';
            return (
              <Pressable
                key={d}
                accessibilityRole="button"
                accessibilityLabel={`Open ${longDay(d)}`}
                onPress={() => onOpen(`/day/${d}` as Href)}
                style={({ pressed }) => [styles.row, { gap: t.space.md, minHeight: 52 }, pressed && { opacity: 0.6 }]}
              >
                <HabitRing habits={habits} fields={fields} size={36} stroke={4} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[t.type.body, { color: t.ink, fontWeight: '600' }]}>{longDay(d)}</Text>
                  {verse ? (
                    <Text numberOfLines={1} style={[t.type.small, { color: t.mute }]}>
                      {cut(verse)}
                    </Text>
                  ) : null}
                  <Text style={[t.type.small, { color: t.mute }]}>
                    {`${score.done}/${score.total} · ${journalAnswered(fields, journalQuestions)}/${journalQuestions.length} journal`}
                  </Text>
                </View>
              </Pressable>
            );
          })}
          {!all && started.length > 10 && <Button label="Show all" variant="secondary" onPress={() => setAll(true)} />}
        </View>
      </Card>

      <Card title="Weeks">{back(week, 8).map((w) => periodRow(w, 'journal-week', w.label.split(' · ')[0]))}</Card>
      <Card title="Months">{back(month, 6).map((m) => periodRow(m, 'journal-month', m.label))}</Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 120, maxWidth: 900, width: '100%', alignSelf: 'center' },
  buttons: { flexDirection: 'row', flexWrap: 'wrap' },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 40 },
  track: { flex: 1, height: 10, overflow: 'hidden', minWidth: 60 },
});
