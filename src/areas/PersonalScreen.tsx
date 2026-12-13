// Personal (spec 8.8): the header line; tiles Open tasks, Overdue, Goals <year>, Day streak; quick
// links to this week's, month's and quarter's reviews; tiles to the Personal parts; and cards for
// goals, the journal, tasks, the next 7 days and projects. Cards fold on the phone.
import type { Href } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { longDay } from '../calendar/DayPanel';
import { addDays, dayKey } from '../days/dates';
import { dayScore } from '../days/dayFields';
import { daysByKey, periodPercent } from '../days/habitStats';
import { useIndex } from '../data/useIndex';
import { goalsOfYear } from '../goals/goal';
import { GoalCard, NewGoal, useGoals } from '../goals/GoalsScreen';
import { useProjects } from '../projects/ProjectsScreen';
import { periodOf } from '../reviews/period';
import { useSharedSettings } from '../settings/useSharedSettings';
import { StatTile, useTasks } from '../tasks/TasksScreen';
import { Card } from '../ui/Card';
import { Button } from '../ui/controls';
import { HabitRing } from '../ui/HabitRing';
import { useNow } from '../ui/useNow';
import { useTheme } from '../ui/useTheme';
import { areaCounts, dayStreak } from './areaStats';
import { AreaEvents, AreaProjects, byListGroup, next7, TaskGroups } from './hubParts';

const AREA = 'personal';
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function PersonalScreen({ onOpen }: { onOpen: (href: Href) => void }) {
  const t = useTheme();
  const now = useNow(60_000);
  const today = dayKey(now);
  const year = now.getFullYear();
  const { habits } = useSharedSettings();
  const byKey = daysByKey(useIndex((ix) => ix.inFolder('days')));
  const allTasks = useTasks();
  const allProjects = useProjects();
  const goals = useGoals();
  const [adding, setAdding] = useState(false);

  const c = areaCounts(AREA, allTasks, allProjects, goals, now);
  const streak = dayStreak(byKey, today);
  const tasks = allTasks.filter((x) => x.area === AREA);
  const projects = allProjects.filter((p) => p.area === AREA && p.status === 'active').sort((a, b) => a.name.localeCompare(b.name));
  const activeGoals = goalsOfYear(goals, year, AREA).filter((g) => g.status === 'active');
  const last30 = Array.from({ length: 30 }, (_, i) => addDays(today, i - 29));
  const last7 = last30.slice(-7);
  const pct30 = periodPercent(last30, byKey, habits);

  const parts: { label: string; href: string }[] = [
    { label: 'Tasks', href: `/tasks?area=${AREA}` },
    { label: 'Projects', href: `/projects?area=${AREA}` },
    { label: 'Goals', href: `/goals?area=${AREA}` },
    { label: 'Journal', href: '/journal' },
    { label: 'Habits', href: '/habits' },
    { label: 'Calendar', href: `/calendar?area=${AREA}` },
  ];

  return (
    <ScrollView contentContainerStyle={[styles.content, { gap: t.space.md }]} keyboardShouldPersistTaps="handled">
      <Text style={[styles.sub, { color: t.onWall2 }]}>
        {`${plural(c.goals, 'goal')} · ${plural(c.openTasks, 'open task')} · ${plural(c.projects, 'project')}`}
      </Text>

      <View style={[styles.wrap, { gap: t.space.sm }]}>
        <StatTile label="Open tasks" value={c.openTasks} />
        <StatTile label="Overdue" value={c.overdue} warn />
        <StatTile label={`Goals ${year}`} value={c.goals} />
        <StatTile label="Day streak" value={streak} />
      </View>

      <View style={[styles.wrap, { gap: t.space.sm }]}>
        <Button label="This week" variant="secondary" onPress={() => onOpen(`/review/${periodOf('week', today).key}` as Href)} />
        <Button label="This month" variant="secondary" onPress={() => onOpen(`/review/${periodOf('month', today).key}` as Href)} />
        <Button label="This quarter" variant="secondary" onPress={() => onOpen(`/review/${periodOf('quarter', today).key}` as Href)} />
      </View>

      <View style={[styles.wrap, { gap: t.space.sm }]}>
        {parts.map((p) => (
          <Button key={p.label} label={p.label} variant="secondary" onPress={() => onOpen(p.href as Href)} />
        ))}
      </View>

      <Card title={`Goals ${year}`} foldKey="personal.goals">
        <View style={{ gap: t.space.sm }}>
          {activeGoals.length === 0 && !adding && <Text style={[t.type.small, { color: t.mute }]}>No goals yet</Text>}
          {activeGoals.slice(0, 5).map((g) => (
            <GoalCard key={g.id} goal={g} now={now} onOpen={() => onOpen(`/goal/${g.id}` as Href)} />
          ))}
          {adding ? (
            <NewGoal
              area={AREA}
              year={year}
              onCancel={() => setAdding(false)}
              onCreated={(id) => {
                setAdding(false);
                onOpen(`/goal/${id}` as Href);
              }}
            />
          ) : (
            <View style={styles.wrap}>
              <Button label="New goal" variant="secondary" onPress={() => setAdding(true)} />
            </View>
          )}
        </View>
      </Card>

      <Card title="Journal" foldKey="personal.journal">
        <View testID="personal-journal" style={{ gap: t.space.sm }}>
          <Text style={[t.type.body, { color: t.ink }]}>{`Day streak: ${plural(streak, 'day')}`}</Text>
          <Text style={[t.type.small, { color: t.mute }]}>{`Habits, last 30 days: ${pct30 === null ? '–' : `${pct30} %`}`}</Text>
          <View style={[styles.row, { justifyContent: 'space-between' }]}>
            {last7.map((d) => (
              <View
                key={d}
                accessible
                accessibilityLabel={`${longDay(d)}: ${dayScore(byKey.get(d) ?? null, habits).percent === null ? 'no day file' : `${dayScore(byKey.get(d) ?? null, habits).percent} %`}`}
                style={{ alignItems: 'center', gap: 2 }}
              >
                {dayScore(byKey.get(d) ?? null, habits).percent === null ? (
                  <View style={{ width: 32, height: 32, alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={[t.type.body, { color: t.mute }]}>–</Text>
                  </View>
                ) : (
                  <HabitRing habits={habits} fields={byKey.get(d) ?? null} size={32} stroke={4} />
                )}
                <Text style={[t.type.small, { color: t.mute }]}>{d.slice(8)}</Text>
              </View>
            ))}
          </View>
        </View>
      </Card>

      <TaskGroups
        title="Tasks"
        foldKey="personal.tasks"
        tasks={tasks}
        now={now}
        onOpen={onOpen}
        groups={[
          ...byListGroup(now, [
            ['overdue', 'Overdue'],
            ['today', 'Today'],
          ]),
          { key: 'next7', title: 'Next 7 days', test: next7(now) },
        ]}
      />
      <AreaEvents area={AREA} today={today} foldKey="personal.events" onOpen={onOpen} />
      <AreaProjects projects={projects} tasks={allTasks} foldKey="personal.projects" onOpen={onOpen} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 120, maxWidth: 900, width: '100%', alignSelf: 'center' },
  sub: { fontSize: 15, fontWeight: '600' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  row: { flexDirection: 'row', alignItems: 'center' },
});
