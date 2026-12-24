// The Areas page (owner's pick A, 24 Dec 2026, docs/mockups/areas): what needs you in Personal and in Work. On a wide PC
// window side by side, each with its one thing on top, the next tasks and the projects; elsewhere two cards with the tasks.
import type { Href } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useIndex } from '../data/useIndex';
import { dayKey } from '../days/dates';
import { daysByKey } from '../days/habitStats';
import { useGoals } from '../goals/GoalsScreen';
import { Empty } from '../god/godUi';
import { AREA_HREF } from '../home/HomeCards';
import { ProjectRow } from '../projects/ProjectRow';
import { NewProject, useProjects } from '../projects/ProjectsScreen';
import { AREAS } from '../settings/sharedSettings';
import { useSharedSettings } from '../settings/useSharedSettings';
import { useNewTask } from '../tasks/NewTask';
import { TaskListRow } from '../tasks/TaskCard';
import { useProjectNames, useTasks } from '../tasks/TasksScreen';
import { Columns } from '../ui/Columns';
import { GlassCard } from '../ui/glass';
import { Pressable } from '../ui/Pressable';
import { rowPress } from '../ui/press';
import { Chevron, Hero, Lines, RowGroup, RowPicture } from '../ui/Rows';
import { TextButton } from '../ui/SectionTitle';
import { useSplit } from '../ui/Sheet';
import { useNow } from '../ui/useNow';
import { useTheme } from '../ui/useTheme';
import { activeProjects, personalHero, workHero } from './areaHeroes';
import { areaCounts } from './areaStats';
import { AreaTasks, nextTasks } from './hubParts';

const TASKS = 4;
const PHONE_TASKS = 3;
const PROJECTS = 3;
type Area = (typeof AREAS)[number];
const some = (n: number, one: string) => (n ? `${n} ${n === 1 ? one : `${one}s`}` : null);

export function AreasOverview({ onOpen }: { onOpen: (href: Href) => void }) {
  const t = useTheme();
  const wide = useSplit();
  const now = useNow(60_000);
  const byKey = daysByKey(useIndex((ix) => ix.inFolder('days')));
  const settings = useSharedSettings();
  const tasks = useTasks();
  const projects = useProjects();
  const goals = useGoals();
  const names = useProjectNames();
  const newTask = useNewTask();
  const [adding, setAdding] = useState<string | null>(null);

  const go = (href: string) => () => onOpen(href as Href);
  const openTask = (id: string) => onOpen(`/task/${id}` as Href);
  const openProject = (id: string) => onOpen(`/project/${id}` as Href);
  const tasksOf = (a: Area) => tasks.filter((x) => x.area === a.id);
  const head = (a: Area) => {
    const c = areaCounts(a.id, tasks, projects, goals, now);
    const counts = [some(c.openTasks, 'task'), some(c.projects, 'project'), some(c.goals, 'goal')].filter(Boolean).join(', ');
    return <Head area={a} counts={counts || 'Nothing open'} onPress={() => onOpen(AREA_HREF[a.id])} />;
  };

  if (!wide)
    return (
      <View style={{ gap: t.space.md }}>
        {AREAS.map((a) => {
          const next = nextTasks(tasksOf(a), now).slice(0, PHONE_TASKS);
          return (
            <GlassCard key={a.id} testID={`area-${a.id}`} style={styles.card}>
              <Lines>
                {head(a)}
                {next.map((x) => (
                  <TaskListRow
                    key={x.id}
                    task={x}
                    projectName={x.project ? names.get(x.project) : undefined}
                    now={now}
                    wide={false}
                    noArea
                    noLine
                    onOpen={openTask}
                  />
                ))}
              </Lines>
            </GlassCard>
          );
        })}
      </View>
    );

  // Two rows of columns, so Projects starts at the same height in both.
  return (
    <View>
      <Columns sizes={AREAS.map(() => 1)}>
        {AREAS.map((a) => {
          const hero = a.id === 'work' ? workHero(now, projects) : personalHero(now, byKey, tasks, settings.habits);
          return (
            <View key={a.id} testID={`area-${a.id}`} style={styles.part}>
              {head(a)}
              <Hero {...hero} onPress={go(hero.href)} />
              <AreaTasks
                area={a.id}
                tasks={tasksOf(a)}
                now={now}
                max={TASKS}
                onNew={() => newTask({ area: a.id }, openTask)}
                onOpen={onOpen}
              />
            </View>
          );
        })}
      </Columns>
      <Columns sizes={AREAS.map(() => 1)}>
        {AREAS.map((a) => {
          const mine = activeProjects(a.id, projects);
          return (
            <View key={a.id} testID={`area-${a.id}-projects`} style={styles.under}>
              {adding === a.id && (
                <NewProject
                  today={dayKey(now)}
                  area={a.id}
                  onCancel={() => setAdding(null)}
                  onCreated={(id) => {
                    setAdding(null);
                    openProject(id);
                  }}
                />
              )}
              <RowGroup title="Projects" right={<TextButton label="New project" onPress={() => setAdding(a.id)} />}>
                {mine.length === 0 && <Empty text="No active projects" />}
                {mine.slice(0, PROJECTS).map((p) => (
                  <ProjectRow key={p.id} project={p} tasks={tasks} now={now} onOpen={openProject} />
                ))}
                {mine.length > PROJECTS && <TextButton label={`+${mine.length - PROJECTS} more`} onPress={go(`/projects?area=${a.id}`)} />}
              </RowGroup>
            </View>
          );
        })}
      </Columns>
    </View>
  );
}

function Head({ area, counts, onPress }: { area: Area; counts: string; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${area.name}, ${counts}`}
      onPress={onPress}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        styles.head,
        hovered && { backgroundColor: t.glass2 },
        rowPress(pressed, 0),
      ]}
    >
      <RowPicture picture={area.picture} size={48} />
      <View style={styles.words}>
        <Text style={[styles.name, { color: t.ink }]}>{area.name}</Text>
        <Text style={[styles.counts, { color: t.mute }]}>{counts}</Text>
      </View>
      <Chevron />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { paddingHorizontal: 16, paddingVertical: 4 },
  part: { gap: 14 },
  under: { gap: 14, paddingTop: 20 },
  // Like a line (Rows.tsx): the grey under the pointer has a margin of its own.
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 64,
    paddingVertical: 8,
    paddingHorizontal: 10,
    marginHorizontal: -10,
    borderRadius: 12,
  },
  words: { flex: 1, minWidth: 0, gap: 1 },
  name: { fontSize: 20, lineHeight: 26, fontWeight: '700', letterSpacing: -0.3 },
  counts: { fontSize: 14, lineHeight: 18 },
});
