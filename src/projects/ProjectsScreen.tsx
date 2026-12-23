// Projects (spec 8.6): the header line, New project, area and status filters, and a card per
// project with its progress ring, the next 3 tasks and Add task.
import { PageHeader, facts } from '../ui/PageHeader';
import { useAreaParam } from '../areas/useAreaParam';
import { useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useWindowSize } from '../ui/useWindowSize';
import { Pressable } from '../ui/Pressable';
import { dayKey } from '../days/dates';
import { useRecordList, useRecords } from '../records/useRecords';
import { AREAS, calendarAreaColor } from '../settings/sharedSettings';
import { useNewTask } from '../tasks/NewTask';
import { whenLabel } from '../tasks/TaskRow';
import { useTasks } from '../tasks/TasksScreen';
import { isOverdue, type Task } from '../tasks/task';
import { Card } from '../ui/Card';
import { ConflictBanner } from '../ui/ConflictBanner';
import { Button, Chip, TextField, withAlpha } from '../ui/controls';
import { FilterChip } from '../ui/FilterChip';
import { GlassCard } from '../ui/glass';
import { THREE_COLUMNS } from '../ui/GlassTabBar';
import { ProgressRing } from '../ui/ProgressRing';
import { useNow } from '../ui/useNow';
import { useTheme } from '../ui/useTheme';
import { nextUp, projectProgress, tasksOf, toProject, type Project } from './project';
import { EmptyState } from '../ui/EmptyState';
import { PAGE_MAX } from '@/src/ui/pageWidth';
import { PageScroll } from '../ui/PageScroll';
import { tellFailed } from '../ui/notice';
import { rowPress, shrink } from '../ui/press';
import { readable } from '../ui/readable';
import { FilterStrip } from '../ui/FilterStrip';
import { usePhoneTop } from '../ui/phoneTop';

type StatusFilter = 'active' | 'done' | 'all';
const STATUS_FILTERS = [
  { value: 'active', label: 'Active' },
  { value: 'done', label: 'Done' },
  { value: 'all', label: 'All' },
] as const;
export const STATUS_LABELS: Record<Project['status'], string> = { active: 'Active', 'on hold': 'On hold', done: 'Done' };

export function useProjects(): Project[] {
  const entries = useRecordList('projects');
  return useMemo(() => entries.map(toProject), [entries]);
}

type Nav = { onOpenProject: (id: string) => void; onOpenTask: (id: string) => void; initialArea?: string };

export function ProjectsScreen({ onOpenProject, onOpenTask, initialArea }: Nav) {
  const t = useTheme();
  const phone = usePhoneTop() !== null;
  const now = useNow(60_000);
  const { width } = useWindowSize();
  const projects = useProjects();
  const tasks = useTasks();
  const [area, setArea] = useAreaParam(initialArea);
  const [status, setStatus] = useState<StatusFilter>('active');
  const [adding, setAdding] = useState(false);
  // Cards side by side on wide windows (owner's mockup: three across).
  const columns = width >= THREE_COLUMNS ? 3 : width >= 760 ? 2 : 1;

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
    <PageScroll contentContainerStyle={[styles.content, { gap: t.space.md }]} keyboardShouldPersistTaps="handled">
      <PageHeader
        picture="PROJECTS.webp"
        title="Projects"
        facts={facts(
          [
            [active, 'active'],
            [openTasks.length, ['open task', 'open tasks']],
            [overdue, 'overdue', true],
          ],
          'No active projects',
        )}
        action={
          adding
            ? undefined
            : { label: 'New project', onPress: () => setAdding(true), phone: { in: 'new', name: 'Project', icon: ['folder', 'folder'] } }
        }
      />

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

      <Filters strip={phone} chosen={`${area} ${status}`}>
        <FilterChip label="All areas" selected={!area} onPress={() => setArea(undefined)} />
        {AREAS.map((a) => (
          <FilterChip key={a.id} label={a.name} selected={area === a.id} onPress={() => setArea(area === a.id ? undefined : a.id)} />
        ))}
        <View style={[styles.divider, { backgroundColor: t.line }]} />
        <View accessibilityRole="radiogroup" accessibilityLabel="Show" style={[styles.chips, phone && styles.oneLine]}>
          {STATUS_FILTERS.map((f) => (
            <FilterChip key={f.value} role="radio" label={f.label} selected={status === f.value} onPress={() => setStatus(f.value)} />
          ))}
        </View>
      </Filters>

      {shown.length === 0 && !adding && (
        <EmptyState
          onWall
          text={projects.length ? 'No projects here' : 'No projects yet'}
          action={projects.length ? undefined : { label: 'Add a project', onPress: () => setAdding(true) }}
        />
      )}
      <View style={styles.grid}>
        {shown.map((p) => (
          <View key={p.id} style={[styles.cell, { width: `${100 / columns}%` }]}>
            <ProjectCard project={p} tasks={tasks} now={now} onOpenProject={onOpenProject} onOpenTask={onOpenTask} />
          </View>
        ))}
      </View>
    </PageScroll>
  );
}

/** On a phone page one row that swipes, else rows that wrap. */
function Filters({ strip, chosen, children }: { strip: boolean; chosen: string; children: ReactNode }) {
  return strip ? <FilterStrip chosen={chosen}>{children}</FilterStrip> : <View style={styles.chips}>{children}</View>;
}

/** A text-only action in the link colour (New project, Add task). */
function LinkButton({ label, accessibilityLabel, onPress }: { label: string; accessibilityLabel?: string; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      hitSlop={8}
      onPress={onPress}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [shrink(pressed), hovered && { opacity: 0.8 }]}
    >
      <Text style={{ color: t.link, fontSize: 15, fontWeight: '600' }}>{label}</Text>
    </Pressable>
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
      tellFailed('Project not created', e);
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

function Pill({ label, color }: { label: string; color: string }) {
  const t = useTheme();
  const tint = t.dark ? 0.26 : 0.18;
  return (
    <View style={[styles.pill, { backgroundColor: withAlpha(color, tint) }]}>
      <Text style={{ color: readable(color, t.dark, tint), fontSize: 11, fontWeight: '700' }}>{label}</Text>
    </View>
  );
}

const GREY = '#8e8e93';
const ORANGE = '#FF9500';

function ProjectCard({ project: p, tasks, now, onOpenProject, onOpenTask }: { project: Project; tasks: Task[]; now: Date } & Nav) {
  const t = useTheme();
  const newTask = useNewTask();
  const progress = projectProgress(p, tasks);
  const mine = tasksOf(p, tasks);
  const overdue = mine.filter((x) => isOverdue(x, now)).length;
  const next = nextUp(p, tasks, now);
  const late = p.status !== 'done' && !!p.due && p.due < dayKey(now);
  const areaColor = calendarAreaColor(p.area) ?? t.fill;
  const areaName = AREAS.find((a) => a.id === p.area)?.name;

  return (
    <GlassCard style={styles.card}>
      <View style={styles.top}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Open ${p.name}`}
          onPress={() => onOpenProject(p.id)}
          style={({ pressed }) => [styles.main, shrink(pressed)]}
        >
          <Text numberOfLines={2} style={[styles.name, { color: t.ink }]}>
            {p.name}
          </Text>
          <View style={styles.pills}>
            {areaName && <Pill label={areaName} color={areaColor} />}
            {p.status !== 'active' && <Pill label={STATUS_LABELS[p.status]} color={GREY} />}
            {p.due && <Pill label={`Due ${whenLabel(p.due, now)}`} color={late ? t.danger : GREY} />}
            {overdue > 0 && <Pill label={`${overdue} overdue`} color={t.danger} />}
          </View>
        </Pressable>
        <ProgressRing percent={progress.percent} size={64} stroke={7} color={areaColor} />
      </View>

      <View style={{ flex: 1 }}>
        <Text style={[t.type.small, { color: t.mute, fontWeight: '600', paddingBottom: 8 }]}>Next up</Text>
        {next.length === 0 ? (
          <Text style={[t.type.body, { color: t.mute, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.line }]}>
            {progress.total > 0 ? 'All tasks done.' : 'No tasks yet.'}
          </Text>
        ) : (
          next.map((x) => {
            const late = isOverdue(x, now);
            return (
              <Pressable
                key={x.id}
                accessibilityRole="button"
                accessibilityLabel={`Open ${x.title}`}
                onPress={() => onOpenTask(x.id)}
                style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
                  styles.next,
                  { borderTopColor: t.line },
                  hovered && { backgroundColor: t.glass2 },
                  rowPress(pressed, 0),
                ]}
              >
                <View style={[styles.circle, { borderColor: late ? t.danger : t.fill }]} />
                <Text numberOfLines={1} style={[t.type.body, { color: t.ink, flex: 1 }]}>
                  {x.priority === 'high' ? <Text style={{ color: readable(ORANGE, t.dark), fontWeight: '800' }}>{'! '}</Text> : null}
                  {x.title}
                </Text>
                {x.due ? (
                  <Text style={{ color: late ? t.danger : t.mute, fontSize: 12, fontWeight: '600' }}>{`Due ${whenLabel(x.due, now)}`}</Text>
                ) : null}
              </Pressable>
            );
          })
        )}
      </View>

      <View style={styles.foot}>
        <Text style={[t.type.small, { color: t.mute }]}>{`${progress.done}/${progress.total} tasks`}</Text>
        {p.status !== 'done' && (
          <LinkButton
            label="Add task"
            accessibilityLabel={`Add task to ${p.name}`}
            onPress={() => newTask({ project: p.id, area: p.area }, onOpenTask)}
          />
        )}
      </View>
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  oneLine: { flexWrap: 'nowrap' },
  content: { padding: 16, paddingBottom: 120, maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center' },
  sub: { fontSize: 15, fontWeight: '500' },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' },
  divider: { width: StyleSheet.hairlineWidth * 2, height: 24, marginHorizontal: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -7 },
  cell: { padding: 7 },
  card: { flex: 1, gap: 14, minHeight: 230 },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  main: { flex: 1, gap: 8, minWidth: 0 },
  name: { fontSize: 20, fontWeight: '700' },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  pill: { borderRadius: 7, paddingHorizontal: 7, paddingVertical: 3 },
  next: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, borderTopWidth: StyleSheet.hairlineWidth, borderRadius: 6 },
  circle: { width: 20, height: 20, borderRadius: 10, borderWidth: 2 },
  foot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
