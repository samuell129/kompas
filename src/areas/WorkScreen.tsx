// Work (spec 8.9): tiles Projects, Open tasks, Overdue; the active Work projects with their due
// date and progress; the open Work tasks by when they're due, each with its tick; and the next 7
// days of Work calendars. No offers, orders or contacts (spec 13).
import type { Href } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { dayKey } from '../days/dates';
import { useGoals } from '../goals/GoalsScreen';
import { useProjects } from '../projects/ProjectsScreen';
import { StatTile, useTasks } from '../tasks/TasksScreen';
import { CardGrid, Span } from '../ui/CardGrid';
import { useNow } from '../ui/useNow';
import { useTheme } from '../ui/useTheme';
import { areaCounts } from './areaStats';
import { AreaEvents, AreaProjects, byListGroup, TaskGroups } from './hubParts';

const AREA = 'work';

export function WorkScreen({ onOpen }: { onOpen: (href: Href) => void }) {
  const t = useTheme();
  const now = useNow(60_000);
  const allTasks = useTasks();
  const allProjects = useProjects();
  const goals = useGoals();
  const c = areaCounts(AREA, allTasks, allProjects, goals, now);
  const projects = allProjects
    .filter((p) => p.area === AREA && p.status === 'active')
    .sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999') || a.name.localeCompare(b.name));

  return (
    <ScrollView contentContainerStyle={[styles.content, { gap: t.space.md }]}>
      <View style={[styles.wrap, { gap: t.space.sm }]}>
        <StatTile label="Projects" value={c.projects} />
        <StatTile label="Open tasks" value={c.openTasks} />
        <StatTile label="Overdue" value={c.overdue} warn />
      </View>
      <CardGrid>
        <Span s={6}>
          <AreaProjects projects={projects} tasks={allTasks} foldKey="work.projects" onOpen={onOpen} />
        </Span>
        <Span s={6}>
          <TaskGroups
            title="Tasks"
            foldKey="work.tasks"
            tasks={allTasks.filter((x) => x.area === AREA)}
            now={now}
            onOpen={onOpen}
            groups={byListGroup(now, [
              ['overdue', 'Overdue'],
              ['today', 'Today'],
              ['week', 'This week'],
              ['later', 'Later'],
              ['nodate', 'No date'],
            ])}
          />
        </Span>
        <Span s={6}>
          <AreaEvents area={AREA} today={dayKey(now)} foldKey="work.events" onOpen={onOpen} />
        </Span>
      </CardGrid>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 120, maxWidth: 1400, width: '100%', alignSelf: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
});
