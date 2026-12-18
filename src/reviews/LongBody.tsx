// The quarter and year reviews' own part (spec 8.16): habits by month as bars, In numbers (days
// started, habit %, tasks done, projects finished, events, goals achieved), and the period's goals.
import type { Href } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { parseKey } from '../days/dates';
import { dayStarted } from '../days/dayFields';
import { daysByKey, periodPercent } from '../days/habitStats';
import { useIndex } from '../data/useIndex';
import { goalsInPeriod } from '../goals/goal';
import { GoalCard, useGoals } from '../goals/GoalsScreen';
import { useProjects } from '../projects/ProjectsScreen';
import { useSharedSettings } from '../settings/useSharedSettings';
import { useTasks } from '../tasks/TasksScreen';
import { Card } from '../ui/Card';
import { Span } from '../ui/CardGrid';
import { useNow } from '../ui/useNow';
import { useTheme } from '../ui/useTheme';
import { monthsOf, type Period } from './period';
import { periodTasks, usePeriodEvents } from './ReviewParts';

// A project marked done before Stage 4 has no finished date; the day its file last changed stands in.
const within = (p: Period, day?: string) => !!day && day.slice(0, 10) >= p.start && day.slice(0, 10) <= p.end;

export function LongBody({ period: p, onOpen }: { period: Period; onOpen: (href: Href) => void }) {
  const t = useTheme();
  const now = useNow(60_000);
  const { habits } = useSharedSettings();
  const byKey = daysByKey(useIndex((ix) => ix.inFolder('days')));
  const tasks = useTasks();
  const projects = useProjects();
  const goals = useGoals();
  const events = usePeriodEvents(p);
  const percent = periodPercent(p.days, byKey, habits);
  const shown = goalsInPeriod(goals, p);

  // A number with no data is left out rather than shown as "–" (Hallmark, 18 Dec).
  const numbers: { label: string; value: string | null }[] = [
    { label: 'Days started', value: String(p.days.filter((d) => dayStarted(byKey.get(d) ?? null)).length) },
    { label: 'Habits', value: percent === null ? null : `${percent} %` },
    { label: 'Tasks done', value: String(periodTasks(tasks, p).done.length) },
    { label: 'Projects finished', value: String(projects.filter((x) => x.status === 'done' && within(p, x.finished ?? x.updated)).length) },
    { label: 'Events', value: events.complete ? String(events.events.length) : null },
    { label: 'Goals achieved', value: String(goals.filter((g) => g.status === 'done' && within(p, g.achieved)).length) },
  ];

  return (
    <>
      <Span s={7}>
        <Card
          title="Habits by month"
          right={<Text style={[t.type.small, { color: t.mute }]}>{percent === null ? '' : `${percent} % overall`}</Text>}
        >
          {monthsOf(p).map((m) => {
            const pct = periodPercent(m.days, byKey, habits);
            const name = parseKey(m.start).toLocaleDateString('en-GB', { month: 'long' });
            return (
              <View
                key={m.key}
                accessible
                accessibilityLabel={`${name}: ${pct === null ? '–' : `${pct} %`}`}
                style={[styles.bar, { gap: t.space.sm }]}
              >
                <Text style={[t.type.small, { color: t.ink, width: 40 }]}>{name.slice(0, 3)}</Text>
                <View style={[styles.track, { backgroundColor: t.line, borderRadius: t.radii.pill }]}>
                  {pct !== null && (
                    <View style={{ width: `${Math.max(pct, 2)}%`, height: '100%', backgroundColor: t.fill, borderRadius: t.radii.pill }} />
                  )}
                </View>
                <Text style={[t.type.small, { color: t.mute, width: 44, textAlign: 'right' }]}>{pct === null ? '–' : `${pct} %`}</Text>
              </View>
            );
          })}
        </Card>
      </Span>

      <Span s={5}>
        <Card title="In numbers">
          <View style={styles.grid}>
            {numbers
              .filter((n) => n.value !== null)
              .map((n) => (
                <View
                  key={n.label}
                  testID={`number-${n.label}`}
                  accessible
                  accessibilityLabel={`${n.label}: ${n.value}`}
                  style={styles.number}
                >
                  <Text style={[t.type.section, { color: t.ink }]}>{n.value}</Text>
                  <Text style={[t.type.small, { color: t.mute }]}>{n.label}</Text>
                </View>
              ))}
          </View>
          {events.note && <Text style={[t.type.small, { color: t.mute }]}>{events.note}</Text>}
        </Card>
      </Span>

      <Span>
        <Card title="Goals">
          <View testID="review-goals" style={{ gap: t.space.sm }}>
            {shown.length === 0 && <Text style={[t.type.small, { color: t.mute }]}>No goals for this period</Text>}
            {shown.map((g) => (
              <GoalCard key={g.id} goal={g} now={now} onOpen={() => onOpen(`/goal/${g.id}` as Href)} />
            ))}
          </View>
        </Card>
      </Span>
    </>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', minHeight: 30 },
  track: { flex: 1, height: 12, overflow: 'hidden' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  number: { minWidth: 120, flexGrow: 1, gap: 2 },
});
