// Health & Fitness (spec 8.11; Apple redesign, 24 Dec 2026): Weight, Sleep and Steps, then Workouts, Recent workouts, the
// notes Sections and the next 30 days of training. Columns split by thin lines on a wide PC window, one under another elsewhere.
import type { Href } from 'expo-router';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { monthsCovering, useMonthEvents } from '../calendar/EventsProvider';
import { statusNote } from '../calendar/CalendarScreen';
import { addDays, dayKey } from '../days/dates';
import { daysByKey } from '../days/habitStats';
import { useIndex } from '../data/useIndex';
import { parseNote } from '../model/note';
import { useNotes } from '../notes/useNotes';
import { useSharedSettings } from '../settings/useSharedSettings';
import { useTasks } from '../tasks/TasksScreen';
import { upcomingEvents } from '../areas/areaStats';
import { AreaHeader } from '../areas/hubTiles';
import { Columns } from '../ui/Columns';
import { useSplit } from '../ui/Sheet';
import { useNow } from '../ui/useNow';
import { useTheme } from '../ui/useTheme';
import { isTraining, metricSummary, recentWorkouts, workoutStats, WORKOUT_HABIT } from './fitnessStats';
import { MetricCard, RecentWorkoutsCard, SectionsCard, TrainingEventsCard, WorkoutsCard } from './healthCards';
import { useRoutines } from './RoutinesScreen';
import { PAGE_MAX } from '@/src/ui/pageWidth';
import { PageScroll } from '../ui/PageScroll';
import { homeLink } from '../ui/PageHeader';
import { usePaper } from '../ui/paper';

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** How many notes of the Health collection are in each section. */
export function sectionCounts(contents: string[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const c of contents) {
    const extra = parseNote(c).extra;
    if (extra.collection !== 'health' || typeof extra.section !== 'string') continue;
    counts[extra.section] = (counts[extra.section] ?? 0) + 1;
  }
  return counts;
}

export function HealthScreen({ onOpen }: { onOpen: (href: Href) => void }) {
  const t = useTheme();
  const wide = useSplit();
  const now = useNow(60_000);
  const today = dayKey(now);
  const byKey = daysByKey(useIndex((ix) => ix.inFolder('days')));
  const tasks = useTasks();
  const routines = useRoutines();
  const settings = useSharedSettings();
  const notes = useNotes('notes');
  const { events, status, loadedAt } = useMonthEvents(monthsCovering(today, addDays(today, 29)));

  const stats = workoutStats(byKey, today);
  const color = settings.habits.find((h) => h.id === WORKOUT_HABIT)?.color ?? t.fill;
  const names = new Map(routines.map((r) => [r.id, r.name]));
  const recent = recentWorkouts(byKey, tasks, (id) => names.get(id), today);
  const training = upcomingEvents(events, today, 30, (e) => isTraining(e.title, settings.trainingWords));
  const counts = useMemo(() => sectionCounts(notes.map((n) => n.content)), [notes]);
  const todayOf = (field: 'weight' | 'sleep' | 'steps') => {
    const v = byKey.get(today)?.[field];
    return typeof v === 'number' ? v : null;
  };

  const metrics = (['weight', 'sleep', 'steps'] as const).map((f) => (
    <MetricCard key={f} field={f} summary={metricSummary(byKey, f, today)} todayValue={todayOf(f)} today={today} />
  ));
  const workouts = <WorkoutsCard stats={stats} goal={settings.workoutWeeklyGoal} byKey={byKey} today={today} color={color} />;
  const recentCard = <RecentWorkoutsCard rows={recent} onOpen={onOpen} />;
  const sections = <SectionsCard counts={counts} onOpen={onOpen} />;
  const next = <TrainingEventsCard events={training} today={today} note={statusNote(status, loadedAt)} onOpen={onOpen} />;

  const paper = usePaper('whole');
  return (
    <PageScroll {...paper} contentContainerStyle={[styles.content, { gap: t.space.md }]} keyboardShouldPersistTaps="handled">
      <AreaHeader
        picture="HEALTH AND FITNESS.webp"
        title="Health & Fitness"
        sub={wide ? '' : `${plural(stats.week, 'workout')} this week`}
        action={{ label: 'Daily note', onPress: () => onOpen(`/day/${today}` as Href), phone: { in: 'top', icon: ['today', 'calendar'] } }}
        links={[
          homeLink(() => onOpen('/' as Href)),
          { label: 'Habits', onPress: () => onOpen('/habits' as Href), phone: { in: 'menu', icon: ['checklist', 'checklist'] } },
        ]}
      />
      {wide ? (
        <>
          <Columns sizes={[1, 1, 1]}>{metrics}</Columns>
          <View style={[styles.line, { backgroundColor: t.line }]} />
          <Columns sizes={[1, 1, 1]}>
            {workouts}
            {recentCard}
            <>
              {sections}
              {next}
            </>
          </Columns>
        </>
      ) : (
        <>
          {metrics}
          {workouts}
          {recentCard}
          {sections}
          {next}
        </>
      )}
    </PageScroll>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 120, maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center' },
  line: { height: StyleSheet.hairlineWidth, marginVertical: 4 },
});
