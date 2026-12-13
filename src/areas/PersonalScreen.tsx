// Personal (spec 8.8): the header line; tiles Open tasks, Overdue, Goals <year>, Day streak; quick
// links to this week's, month's and quarter's reviews; tiles to the Personal parts; and cards for
// goals, the journal, tasks, the next 7 days and projects. Cards fold on the phone.
import type { Href } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { longDay } from '../calendar/DayPanel';
import { addDays, dayKey, parseKey } from '../days/dates';
import { dayScore, dayStarted } from '../days/dayFields';
import { daysByKey, periodPercent } from '../days/habitStats';
import { useIndex } from '../data/useIndex';
import { goalsOfYear } from '../goals/goal';
import { GoalCard, NewGoal, useGoals } from '../goals/GoalsScreen';
import { useProjects } from '../projects/ProjectsScreen';
import { periodOf } from '../reviews/period';
import { useSharedSettings } from '../settings/useSharedSettings';
import { StatTile, useTasks } from '../tasks/TasksScreen';
import { Card } from '../ui/Card';
import { CardGrid, Span } from '../ui/CardGrid';
import { Button } from '../ui/controls';
import { HabitRing } from '../ui/HabitRing';
import { useNow } from '../ui/useNow';
import { useTheme } from '../ui/useTheme';
import { areaCounts, dayStreak } from './areaStats';
import { PartTiles, QuickTiles, Stat, type Part, type Quick } from './hubTiles';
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

  const todayScore = dayScore(byKey.get(today) ?? null, habits);
  const started = [...byKey.entries()].filter(([, f]) => dayStarted(f)).length;
  const week = periodOf('week', today);
  const quarter = periodOf('quarter', today);

  const quick: Quick[] = [
    { label: 'Today', value: now.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }), href: `/day/${today}` },
    { label: 'This week', value: week.label.split(' · ')[0], href: `/review/${week.key}` },
    { label: 'This month', value: now.toLocaleDateString('en-GB', { month: 'long' }), href: `/review/${periodOf('month', today).key}` },
    { label: 'This quarter', value: quarter.label, href: `/review/${quarter.key}` },
  ];
  const parts: Part[] = [
    {
      label: 'Tasks',
      icon: '✅',
      sub: `${c.openTasks} open${c.overdue ? ` · ${c.overdue} overdue` : ''}`,
      warn: c.overdue > 0,
      href: `/tasks?area=${AREA}`,
    },
    { label: 'Projects', icon: '📁', sub: `${c.projects} active`, href: `/projects?area=${AREA}` },
    { label: 'Goals', icon: '🎯', sub: `${c.goals} active in ${year}`, href: `/goals?area=${AREA}` },
    { label: 'Journal', icon: '📔', sub: `${plural(streak, 'day')} streak`, href: '/journal' },
    { label: 'Habits', icon: '🔁', sub: `${todayScore.done} of ${todayScore.total} today`, href: '/habits' },
    { label: 'Calendar', icon: '📅', sub: 'Personal events', href: `/calendar?area=${AREA}` },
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

      <QuickTiles tiles={quick} onOpen={onOpen} />

      <CardGrid>
        <PartTiles title="Parts of Personal" parts={parts} onOpen={onOpen} />

        <Span s={7}>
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
        </Span>

        <Span s={5}>
          <Card title="Journal" foldKey="personal.journal">
            <View testID="personal-journal" style={{ gap: t.space.md }}>
              <View style={[styles.row, { gap: t.space.md }]}>
                <Stat value={String(streak)} label="day streak" />
                <Stat
                  value={pct30 === null ? '–' : `${pct30} %`}
                  label="habits, 30 days"
                  a11y={`Habits, 30 days: ${pct30 === null ? '–' : `${pct30} %`}`}
                />
                <Stat value={String(started)} label="days started" />
              </View>
              <View style={[styles.row, { justifyContent: 'space-between' }]}>
                {last7.map((d) => {
                  const score = dayScore(byKey.get(d) ?? null, habits);
                  return (
                    <View
                      key={d}
                      accessible
                      accessibilityLabel={`${longDay(d)}: ${score.percent === null ? 'no day file' : `${score.percent} %`}`}
                      style={{ alignItems: 'center', gap: 2 }}
                    >
                      <Text style={[t.type.small, { color: t.mute }]}>
                        {parseKey(d).toLocaleDateString('en-GB', { weekday: 'short' }).slice(0, 2)}
                      </Text>
                      {score.percent === null ? (
                        <View style={{ width: 32, height: 32, alignItems: 'center', justifyContent: 'center' }}>
                          <Text style={[t.type.body, { color: t.mute }]}>–</Text>
                        </View>
                      ) : (
                        <HabitRing habits={habits} fields={byKey.get(d) ?? null} size={32} stroke={4} />
                      )}
                      <Text style={[t.type.small, { color: t.mute }]}>{score.percent === null ? '–' : String(score.done)}</Text>
                    </View>
                  );
                })}
              </View>
            </View>
          </Card>
        </Span>

        <Span s={6}>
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
        </Span>
        <Span s={6}>
          <AreaEvents area={AREA} today={today} foldKey="personal.events" onOpen={onOpen} />
        </Span>
        <Span s={6}>
          <AreaProjects projects={projects} tasks={allTasks} foldKey="personal.projects" onOpen={onOpen} />
        </Span>
      </CardGrid>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 120, maxWidth: 1400, width: '100%', alignSelf: 'center' },
  sub: { fontSize: 15, fontWeight: '600' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  row: { flexDirection: 'row', alignItems: 'center' },
});
