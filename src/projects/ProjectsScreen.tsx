// Projects (spec 8.6): the header line, New project, area and status filters, and a card per
// project with its progress ring, the next 3 tasks and Add task.
import { useAreaParam } from '../areas/useAreaParam';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { dayKey } from '../days/dates';
import { useRecordList, useRecords } from '../records/useRecords';
import { AREAS } from '../settings/sharedSettings';
import { useNewTask } from '../tasks/NewTask';
import { AreaPicture, whenLabel } from '../tasks/TaskRow';
import { useTasks } from '../tasks/TasksScreen';
import { isOverdue, type Task } from '../tasks/task';
import { Card } from '../ui/Card';
import { ConflictBanner } from '../ui/ConflictBanner';
import { Button, Chip, Segmented, TextField } from '../ui/controls';
import { GlassCard } from '../ui/glass';
import { ProgressRing } from '../ui/ProgressRing';
import { useNow } from '../ui/useNow';
import { useTheme } from '../ui/useTheme';
import { nextUp, projectProgress, tasksOf, toProject, type Project } from './project';

type StatusFilter = 'active' | 'done' | 'all';
const STATUS_FILTERS = [
  { value: 'active', label: 'Active' },
  { value: 'done', label: 'Done' },
  { value: 'all', label: 'All' },
] as const;
export const STATUS_LABELS: Record<Project['status'], string> = { active: 'Active', 'on hold': 'On hold', done: 'Done' };

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function useProjects(): Project[] {
  const entries = useRecordList('projects');
  return useMemo(() => entries.map(toProject), [entries]);
}

type Nav = { onOpenProject: (id: string) => void; onOpenTask: (id: string) => void; initialArea?: string };

export function ProjectsScreen({ onOpenProject, onOpenTask, initialArea }: Nav) {
  const t = useTheme();
  const now = useNow(60_000);
  const projects = useProjects();
  const tasks = useTasks();
  const [area, setArea] = useAreaParam(initialArea);
  const [status, setStatus] = useState<StatusFilter>('active');
  const [adding, setAdding] = useState(false);

  // Header: open projects (active or on hold) and their open tasks.
  const live = new Set(projects.filter((p) => p.status !== 'done').map((p) => p.id));
  const openTasks = tasks.filter((x) => x.status !== 'done' && x.project && live.has(x.project));
  const active = projects.filter((p) => p.status === 'active').length;
  const overdue = openTasks.filter((x) => isOverdue(x, now)).length;

  // "Active" shows everything not done, so a project on hold is not lost from view.
  const shown = projects
    .filter((p) => (status === 'all' ? true : status === 'done' ? p.status === 'done' : p.status !== 'done'))
    .filter((p) => !area || p.area === area)
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <ScrollView contentContainerStyle={[styles.content, { gap: t.space.md }]} keyboardShouldPersistTaps="handled">
      <View style={[styles.head, { gap: t.space.sm }]}>
        <Text style={[styles.sub, { color: t.onWall2, flexShrink: 1 }]}>
          {`${active} active · ${plural(openTasks.length, 'open task')} · ${overdue} overdue`}
        </Text>
        {!adding && <Button label="New project" onPress={() => setAdding(true)} />}
      </View>

      <ConflictBanner />

      {adding && (
        <NewProject
          today={dayKey(now)}
          onCancel={() => setAdding(false)}
          onCreated={(id) => {
            setAdding(false);
            onOpenProject(id);
          }}
        />
      )}

      <View style={{ gap: t.space.sm }}>
        <View style={styles.chips}>
          <Chip label="All" selected={!area} onPress={() => setArea(undefined)} />
          {AREAS.map((a) => (
            <Chip key={a.id} label={a.name} selected={area === a.id} onPress={() => setArea(area === a.id ? undefined : a.id)} />
          ))}
        </View>
        <Segmented size="small" accessibilityLabel="Show" options={STATUS_FILTERS} value={status} onChange={setStatus} />
      </View>

      {shown.length === 0 && <Text style={[t.type.body, { color: t.onWall2 }]}>No projects here yet</Text>}
      {shown.map((p) => (
        <ProjectCard key={p.id} project={p} tasks={tasks} now={now} onOpenProject={onOpenProject} onOpenTask={onOpenTask} />
      ))}
    </ScrollView>
  );
}

function NewProject({ today, onCancel, onCreated }: { today: string; onCancel: () => void; onCreated: (id: string) => void }) {
  const t = useTheme();
  const records = useRecords();
  const [name, setName] = useState('');
  const [area, setArea] = useState<string | undefined>();
  const [saving, setSaving] = useState(false);

  const create = async () => {
    const clean = name.trim();
    if (!clean || saving) return;
    setSaving(true);
    try {
      const id = await records.create('projects', 'project', clean, { name: clean, status: 'active', area, start: today });
      onCreated(id);
    } catch (e) {
      console.warn('Creating the project failed', e);
      setSaving(false);
    }
  };

  return (
    <Card title="New project">
      <View style={{ gap: t.space.sm }}>
        <TextField
          accessibilityLabel="Project name"
          placeholder="Name"
          value={name}
          onChangeText={setName}
          onSubmitEditing={create}
          autoFocus
        />
        <View style={styles.chips}>
          {AREAS.map((a) => (
            <Chip
              key={a.id}
              label={a.name}
              accessibilityLabel={`${a.name} area`}
              selected={area === a.id}
              onPress={() => setArea(area === a.id ? undefined : a.id)}
            />
          ))}
        </View>
        <View style={[styles.chips, { gap: t.space.sm }]}>
          <Button label="Create" accessibilityLabel="Create project" disabled={!name.trim() || saving} onPress={create} />
          <Button label="Cancel" variant="secondary" onPress={onCancel} />
        </View>
      </View>
    </Card>
  );
}

function ProjectCard({ project: p, tasks, now, onOpenProject, onOpenTask }: { project: Project; tasks: Task[]; now: Date } & Nav) {
  const t = useTheme();
  const newTask = useNewTask();
  const progress = projectProgress(p, tasks);
  const mine = tasksOf(p, tasks);
  const overdue = mine.filter((x) => isOverdue(x, now)).length;
  const next = nextUp(p, tasks, now);
  const late = p.status !== 'done' && !!p.due && p.due < dayKey(now);

  return (
    <GlassCard>
      <View style={{ gap: t.space.sm }}>
        <View style={[styles.top, { gap: t.space.md }]}>
          <ProgressRing percent={progress.percent} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Open ${p.name}`}
            onPress={() => onOpenProject(p.id)}
            style={({ pressed }) => [styles.main, pressed && { opacity: 0.6 }]}
          >
            <Text numberOfLines={2} style={[t.type.body, { color: t.ink, fontWeight: '600' }]}>
              {p.name}
            </Text>
            <Text numberOfLines={1} style={[t.type.small, { color: t.mute }]}>
              {STATUS_LABELS[p.status]}
              {p.due ? <Text style={late ? { color: t.danger } : undefined}>{` · Due ${whenLabel(p.due, now)}`}</Text> : null}
              {overdue > 0 ? <Text style={{ color: t.danger }}>{` · ${overdue} overdue`}</Text> : null}
              {` · ${plural(progress.total, 'task')}`}
            </Text>
          </Pressable>
          <AreaPicture area={p.area} size={22} />
        </View>

        {next.length > 0 && (
          <View style={{ gap: 2 }}>
            <Text style={[t.type.small, { color: t.mute, fontWeight: '600' }]}>Next up</Text>
            {next.map((x) => (
              <Pressable
                key={x.id}
                accessibilityRole="button"
                accessibilityLabel={`Open ${x.title}`}
                onPress={() => onOpenTask(x.id)}
                style={({ pressed }) => [styles.next, pressed && { opacity: 0.6 }]}
              >
                <Text numberOfLines={1} style={[t.type.body, { color: t.ink, flexShrink: 1 }]}>
                  {x.title}
                </Text>
                {x.due ? (
                  <Text style={[t.type.small, { color: isOverdue(x, now) ? t.danger : t.mute }]}>{whenLabel(x.due, now)}</Text>
                ) : null}
              </Pressable>
            ))}
          </View>
        )}

        {p.status !== 'done' && (
          <View style={styles.chips}>
            <Button
              label="Add task"
              variant="secondary"
              accessibilityLabel={`Add task to ${p.name}`}
              onPress={() => newTask({ project: p.id, area: p.area }, onOpenTask)}
            />
          </View>
        )}
      </View>
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 120, maxWidth: 900, width: '100%', alignSelf: 'center' },
  sub: { fontSize: 15, fontWeight: '600' },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  top: { flexDirection: 'row', alignItems: 'center' },
  main: { flex: 1, gap: 2, minWidth: 0 },
  next: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 36 },
});
