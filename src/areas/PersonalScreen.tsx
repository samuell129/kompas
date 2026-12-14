// Personal (spec 8.8; owner's mockup 2026-12-14): the picture, title and line; tiles Open tasks, Overdue, Goals <year>, Day streak; quick
// links to this week's, month's and quarter's reviews; tiles to the Personal parts; and cards for
// goals, the journal, tasks, the next 7 days and projects. Cards fold on the phone.
import type { Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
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
import { HabitRing } from '../ui/HabitRing';
import { useNow } from '../ui/useNow';
import { useTheme } from '../ui/useTheme';
import { areaCounts, dayStreak, upcomingEvents } from './areaStats';
import { AreaHeader, PartTiles, QuickTiles, StatBox, type Part, type Quick } from './hubTiles';
import { EmptyCircle } from '../reviews/WeekBody';
import { useNewTask } from '../tasks/NewTask';
import { DoneIcon, OpenIcon, OverdueIcon, StreakIcon } from '../tasks/taskIcons';
import { monthsCovering, useMonthEvents } from '../calendar/EventsProvider';
import { areaOfCalendar } from '../settings/sharedSettings';
import { AreaEvents, AreaProjects, byListGroup, next7, TaskGroups } from './hubParts';

const AREA = 'personal';
/** Calendars shown on Personal: its own and Family's (owner, 2026-12-14: the family calendar is personal life). */
const EVENT_AREAS: string[] = [AREA, 'family'];
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function PersonalScreen({ onOpen }: { onOpen: (href: Href) => void }) {
  const t = useTheme();
  const now = useNow(60_000);
  const today = dayKey(now);
  const year = now.getFullYear();
  const byKey = daysByKey(useIndex((ix) => ix.inFolder('days')));
  const allTasks = useTasks();
  const allProjects = useProjects();
  const goals = useGoals();
  const [adding, setAdding] = useState(false);
  const newTask = useNewTask();
  const settings = useSharedSettings();
  const { habits } = settings;
  const { events } = useMonthEvents(monthsCovering(dayKey(now), addDays(dayKey(now), 6)));

  const c = areaCounts(AREA, allTasks, allProjects, goals, now);
  const streak = dayStreak(byKey, today);
  const tasks = allTasks.filter((x) => x.area === AREA);
  const projects = allProjects.filter((p) => p.area === AREA && p.status === 'active').sort((a, b) => a.name.localeCompare(b.name));
  const activeGoals = goalsOfYear(goals, year, AREA).filter((g) => g.status === 'active');
  const last30 = Array.from({ length: 30 }, (_, i) => addDays(today, i - 29));
  const last7 = last30.slice(-7);
  const pct30 = periodPercent(last30, byKey, habits);

  const todayScore = dayScore(byKey.get(today) ?? null, habits);
  const weekEvents = upcomingEvents(events, today, 7, (e) => EVENT_AREAS.includes(areaOfCalendar(settings, e.calendarId) ?? '')).length;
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
      picture: 'TO-DO.svg',
      sub: `${c.openTasks} open${c.overdue ? ` · ${c.overdue} overdue` : ''}`,
      href: `/tasks?area=${AREA}`,
    },
    { label: 'Projects', icon: '📁', picture: 'PROJECTS.svg', sub: `${c.projects} active`, href: `/projects?area=${AREA}` },
    { label: 'Goals', icon: '🎯', sub: `${c.goals} active in ${year}`, href: `/goals?area=${AREA}` },
    { label: 'Journal', icon: '📔', sub: `${streak}-day streak`, href: '/journal' },
    { label: 'Habits', icon: '🔁', sub: `${todayScore.done} of ${todayScore.total} today`, href: '/habits' },
    { label: 'Calendar', icon: '📅', sub: `${plural(weekEvents, 'event')} this week`, href: `/calendar?area=${AREA}` },
  ];

  return (
    <ScrollView contentContainerStyle={[styles.content, { gap: t.space.md }]} keyboardShouldPersistTaps="handled">
      <AreaHeader
        picture="PERSONAL.webp"
        title="Personal"
        sub={`${plural(c.goals, 'goal')} · ${plural(c.openTasks, 'open task')} · ${plural(c.projects, 'project')}`}
        buttons={[
          { label: 'Today', onPress: () => onOpen(`/day/${today}` as Href) },
          { label: 'Home', onPress: () => onOpen('/' as Href) },
        ]}
      />

      <View style={[styles.wrap, { gap: t.space.sm }]}>
        <StatTile label="Open tasks" value={c.openTasks} icon={OpenIcon} color="#0A84FF" />
        <StatTile label="Overdue" value={c.overdue} icon={OverdueIcon} color="#FF3B30" />
        <StatTile label={`Goals ${year}`} value={c.goals} icon={DoneIcon} color="#0A84FF" />
        <StatTile label="Day streak" value={streak} icon={StreakIcon} color="#34C759" />
      </View>

      <QuickTiles tiles={quick} onOpen={onOpen} />

      <PartTiles parts={parts} onOpen={onOpen} />

      <CardGrid>
        <Span s={7}>
          <Card
            title={`Goals ${year}`}
            foldKey="personal.goals"
            style={{ flex: 1 }}
            right={
              !adding ? (
                <Pressable accessibilityRole="button" hitSlop={6} onPress={() => setAdding(true)}>
                  <Text style={{ color: t.link, fontSize: 15, fontWeight: '600' }}>New goal</Text>
                </Pressable>
              ) : undefined
            }
          >
            <View style={{ gap: t.space.sm }}>
              {activeGoals.length === 0 && !adding && (
                <Text style={{ color: t.mute, fontSize: 15 }}>
                  {`No goals for ${year} yet. Start in `}
                  <Text accessibilityRole="link" style={{ color: t.link }} onPress={() => onOpen(`/goals?area=${AREA}` as Href)}>
                    Goals
                  </Text>
                  .
                </Text>
              )}
              {activeGoals.slice(0, 5).map((g) => (
                <GoalCard key={g.id} goal={g} now={now} onOpen={() => onOpen(`/goal/${g.id}` as Href)} />
              ))}
              {adding && (
                <NewGoal
                  area={AREA}
                  year={year}
                  onCancel={() => setAdding(false)}
                  onCreated={(id) => {
                    setAdding(false);
                    onOpen(`/goal/${id}` as Href);
                  }}
                />
              )}
            </View>
          </Card>
        </Span>

        <Span s={5}>
          <Card title="Journal" foldKey="personal.journal" style={{ flex: 1 }}>
            <View testID="personal-journal" style={{ gap: t.space.md }}>
              <View style={[styles.row, { gap: t.space.sm }]}>
                <StatBox value={String(streak)} label="day streak" />
                <StatBox
                  value={pct30 === null ? '–' : `${pct30}%`}
                  label="habits, 30 days"
                  a11y={`Habits, 30 days: ${pct30 === null ? '–' : `${pct30} %`}`}
                />
                <StatBox value={String(started)} label="daily notes" />
              </View>
              <View style={[styles.row, { justifyContent: 'space-between' }]}>
                {last7.map((d) => {
                  const score = dayScore(byKey.get(d) ?? null, habits);
                  return (
                    <View
                      key={d}
                      accessible
                      accessibilityLabel={`${longDay(d)}: ${score.percent === null ? 'no day file' : `${score.percent} %`}`}
                      style={{ alignItems: 'center', gap: 4 }}
                    >
                      <Text style={[t.type.small, { color: t.mute }]}>
                        {parseKey(d).toLocaleDateString('en-GB', { weekday: 'short' }).slice(0, 2)}
                      </Text>
                      {score.percent === null ? (
                        <EmptyCircle size={32} />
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
            fill
            max={5}
            moreHref={`/tasks?area=${AREA}`}
            onNew={() => newTask({ area: AREA }, (id) => onOpen(`/task/${id}` as Href))}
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
          <AreaEvents area={AREA} alsoAreas={['family']} today={today} foldKey="personal.events" onOpen={onOpen} fill />
        </Span>
        <Span s={12}>
          <AreaProjects
            projects={projects}
            tasks={allTasks}
            foldKey="personal.projects"
            onOpen={onOpen}
            allHref={`/projects?area=${AREA}`}
          />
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
