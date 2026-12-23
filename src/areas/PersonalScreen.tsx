// Personal (spec 8.8; owner's mockup 2026-12-14): the one page header, its facts line (open tasks, overdue, goals, projects, streak; phase 2); quick
// links to this week's, month's and quarter's reviews; tiles to the Personal parts; and cards for
// goals, the journal, tasks, the next 7 days and projects. Cards fold on the phone.
import { facts, homeLink } from '../ui/PageHeader';
import type { Href } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { longDay } from '../calendar/DayPanel';
import { addDays, dayKey, parseKey } from '../days/dates';
import { dayScore, dayStarted } from '../days/dayFields';
import { daysByKey, periodPercent } from '../days/habitStats';
import { useIndex } from '../data/useIndex';
import { useGoals } from '../goals/GoalsScreen';
import { useProjects } from '../projects/ProjectsScreen';
import { periodOf } from '../reviews/period';
import { useSharedSettings } from '../settings/useSharedSettings';
import { FoldersCard } from '../personal/FoldersCard';
import { useTasks } from '../tasks/TasksScreen';
import { Card } from '../ui/Card';
import { CardGrid, Span } from '../ui/CardGrid';
import { HabitRing } from '../ui/HabitRing';
import { useNow } from '../ui/useNow';
import { useTheme } from '../ui/useTheme';
import { areaCounts, dayStreak, streakText, upcomingEvents } from './areaStats';
import { AreaGoals } from './AreaGoals';
import { AreaHeader, PartPictures, QuickTiles, Stat, type Part, type Quick } from './hubTiles';
import { NARROW_TABLE } from '../ui/narrowTable';
import { useWindowSize } from '../ui/useWindowSize';
import { EmptyCircle } from '../reviews/WeekBody';
import { useNewTask } from '../tasks/NewTask';
import { monthsCovering, useMonthEvents } from '../calendar/EventsProvider';
import { areaOfCalendar } from '../settings/sharedSettings';
import { AreaEvents, AreaProjects, byListGroup, next7, TaskGroups } from './hubParts';
import { PAGE_MAX } from '@/src/ui/pageWidth';
import { PageScroll } from '../ui/PageScroll';

const AREA = 'personal';
/** Calendars shown on Personal: its own and Family's (owner, 2026-12-14: the family calendar is personal life). */
const EVENT_AREAS: string[] = [AREA, 'family'];
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function PersonalScreen({ onOpen }: { onOpen: (href: Href) => void }) {
  const t = useTheme();
  const ring = useWindowSize().width < NARROW_TABLE ? 24 : 32;
  const now = useNow(60_000);
  const today = dayKey(now);
  const year = now.getFullYear();
  const byKey = daysByKey(useIndex((ix) => ix.inFolder('days')));
  const allTasks = useTasks();
  const allProjects = useProjects();
  const goals = useGoals();
  const newTask = useNewTask();
  const settings = useSharedSettings();
  const { habits } = settings;
  const { events } = useMonthEvents(monthsCovering(dayKey(now), addDays(dayKey(now), 6)));

  const c = areaCounts(AREA, allTasks, allProjects, goals, now);
  const streak = dayStreak(byKey, today);
  const tasks = allTasks.filter((x) => x.area === AREA);
  const projects = allProjects.filter((p) => p.area === AREA && p.status === 'active').sort((a, b) => a.name.localeCompare(b.name));
  const last30 = Array.from({ length: 30 }, (_, i) => addDays(today, i - 29));
  const last7 = last30.slice(-7);
  const pct30 = periodPercent(last30, byKey, habits);

  const todayScore = dayScore(byKey.get(today) ?? null, habits, today);
  const weekEvents = upcomingEvents(events, today, 7, (e) => EVENT_AREAS.includes(areaOfCalendar(settings, e.calendarId) ?? '')).length;
  const started = [...byKey.entries()].filter(([, f]) => dayStarted(f)).length;
  const week = periodOf('week', today);
  const quarter = periodOf('quarter', today);

  const quick: Quick[] = [
    {
      label: 'Daily note',
      value: now.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }),
      href: `/day/${today}`,
    },
    { label: 'This week', value: week.label.split(', ')[0], href: `/review/${week.key}` },
    { label: 'This month', value: now.toLocaleDateString('en-GB', { month: 'long' }), href: `/review/${periodOf('month', today).key}` },
    { label: 'This quarter', value: quarter.label, href: `/review/${quarter.key}` },
  ];
  const parts: Part[] = [
    {
      label: 'Tasks',

      picture: 'TO-DO.webp',
      sub: `${c.openTasks} open${c.overdue ? `, ${c.overdue} overdue` : ''}`,
      href: `/tasks?area=${AREA}`,
    },
    { label: 'Projects', picture: 'PROJECTS.webp', sub: `${c.projects} active`, href: `/projects?area=${AREA}` },
    { label: 'Goals', picture: 'GOALS.webp', sub: `${c.goals} active in ${year}`, href: `/goals?area=${AREA}` },
    { label: 'Journal', picture: 'JOURNAL.webp', sub: streakText(streak), href: '/journal' },
    { label: 'Habits', picture: 'HABITS.webp', sub: `${todayScore.done} of ${todayScore.total} today`, href: '/habits' },
    {
      label: 'Calendar',

      picture: 'CALENDAR.webp',
      sub: `${plural(weekEvents, 'event')} this week`,
      href: `/calendar?area=${AREA}`,
    },
  ];

  return (
    <PageScroll contentContainerStyle={[styles.content, { gap: t.space.md }]} keyboardShouldPersistTaps="handled">
      <AreaHeader
        picture="PERSONAL.webp"
        title="Personal"
        sub={facts(
          [
            [c.openTasks, ['open task', 'open tasks']],
            [c.overdue, 'overdue', true],
            [c.goals, ['goal', 'goals']],
            [c.projects, ['project', 'projects']],
            [streak, '-day streak'],
          ],
          'Nothing open yet',
        )}
        // On the phone its tile, right below, opens it.
        action={{ label: 'Daily note', onPress: () => onOpen(`/day/${today}` as Href), phone: { in: 'none' } }}
        links={[homeLink(() => onOpen('/' as Href))]}
      />

      <QuickTiles tiles={quick} onOpen={onOpen} />

      <PartPictures parts={parts} onOpen={onOpen} />

      <FoldersCard onOpen={onOpen} />

      <CardGrid>
        <Span s={7}>
          <AreaGoals area={AREA} now={now} onOpen={onOpen} />
        </Span>

        <Span s={5}>
          <Card title="Journal" foldKey="personal.journal" style={{ flex: 1 }}>
            <View testID="personal-journal" style={{ gap: t.space.md }}>
              {/* Plain figures, no boxes (Hallmark B, 18 Dec); a figure with no data is left out. */}
              <View style={[styles.row, { gap: t.space.lg }]}>
                <Stat value={String(streak)} label="day streak" />
                {pct30 !== null && <Stat value={`${pct30}%`} label="habits, 30 days" a11y={`Habits, 30 days: ${pct30} %`} />}
                <Stat value={String(started)} label="daily notes" />
              </View>
              <View style={[styles.row, { justifyContent: 'space-between' }]}>
                {last7.map((d) => {
                  const score = dayScore(byKey.get(d) ?? null, habits, d);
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
                        <EmptyCircle size={ring} />
                      ) : (
                        <HabitRing habits={habits} day={d} fields={byKey.get(d) ?? null} size={ring} stroke={4} />
                      )}
                      <Text style={[t.type.small, { color: t.mute }]}>{score.percent === null ? ' ' : String(score.done)}</Text>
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
    </PageScroll>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 120, maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center' },
  sub: { fontSize: 15, fontWeight: '600' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  row: { flexDirection: 'row', alignItems: 'center' },
});
