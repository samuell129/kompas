// Tasks (spec 8.5): the header line, four count tiles, filters, the tasks grouped by when they
// are due (List), and the Quick tasks and To buy lists at the bottom.
import { useAreaParam } from '../areas/useAreaParam';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { dayKey } from '../days/dates';
import { useRecordList, useRecords } from '../records/useRecords';
import { AREAS } from '../settings/sharedSettings';
import { Button, Segmented, TextField, withAlpha } from '../ui/controls';
import { Dropdown } from '../ui/Dropdown';
import { CheckCircle, FilterChip } from '../ui/FilterChip';
import { DoneIcon, OpenIcon, OverdueIcon, WeekIcon } from './taskIcons';
import { ConflictBanner } from '../ui/ConflictBanner';
import { SIDEBAR_MIN_WIDTH } from '../ui/GlassTabBar';
import { GlassCard } from '../ui/glass';
import { useNow } from '../ui/useNow';
import { usePersistentFlag } from '../ui/usePersistentFlag';
import { useTheme } from '../ui/useTheme';
import { Board } from './Board';
import { statusForColumn } from './drag';
import { ListCard } from './ListCard';
import { useNewTask } from './NewTask';
import { AreaPicture } from './TaskRow';
import { TaskListRow } from './TaskCard';
import { NOT_WORK, doneRecently, listGroup, matches, taskCounts, toTask, withStatus, type Column, type ListGroup, type Task } from './task';
import { TitleRow } from '../ui/TitleRow';
import { PAGE_MAX } from '@/src/ui/pageWidth';

const GROUPS: { key: ListGroup; title: string; color?: string }[] = [
  { key: 'overdue', title: 'Overdue', color: '#FF3B30' },
  { key: 'today', title: 'Today', color: '#0A84FF' },
  { key: 'week', title: 'This week', color: '#FF9500' },
  { key: 'later', title: 'Later' },
  { key: 'nodate', title: 'No date' },
];

const PRIORITIES = [
  { value: 'any', label: 'Any priority' },
  { value: 'high', label: 'High' },
  { value: 'normal', label: 'Normal' },
  { value: 'low', label: 'Low' },
] as const;

/** The area filters (owner's mockup 2026-12-14): All but Work, then each area. */
const FILTER_AREAS = [{ id: NOT_WORK, name: 'All but Work' }, ...AREAS];

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Projects by id, for the name shown on each task. */
export function useProjectNames(): Map<string, string> {
  const entries = useRecordList('projects');
  return useMemo(() => new Map(entries.map((e) => [String(e.fields.id), String(e.fields.name ?? e.path)])), [entries]);
}

export function useTasks(): Task[] {
  const entries = useRecordList('tasks');
  return useMemo(() => entries.map(toTask), [entries]);
}

export function StatTile({
  label,
  value,
  warn,
  icon,
  color,
}: {
  label: string;
  value: number;
  warn?: boolean;
  /** A line icon in a tinted square (owner's mockup 2026-12-14). */
  icon?: (p: { color: string; size?: number }) => React.ReactElement;
  color?: string;
}) {
  const t = useTheme();
  const Icon = icon;
  return (
    <GlassCard accessible accessibilityLabel={`${label}: ${value}`} style={[styles.tile, Icon && styles.tileRow]}>
      {Icon && color && (
        <View style={[styles.tileIcon, { backgroundColor: withAlpha(color, 0.18) }]}>
          <Icon color={color} size={20} />
        </View>
      )}
      <View style={{ gap: 0 }}>
        <Text style={[styles.tileValue, { color: warn && value > 0 && !Icon ? t.danger : t.ink }]}>{value}</Text>
        <Text style={[t.type.small, { color: t.mute }]}>{label}</Text>
      </View>
    </GlassCard>
  );
}

/** A List group's heading (owner's mockup 2026-12-14): a coloured dot, the name and a count badge. */
function GroupHead({ title, count, color, chevron }: { title: string; count: number; color: string; chevron?: string }) {
  const t = useTheme();
  return (
    <View style={styles.groupHead}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />
      <Text style={{ color: t.ink, fontSize: 16, fontWeight: '700' }}>{title}</Text>
      <View style={[styles.count, { backgroundColor: t.glass2 }]}>
        <Text style={{ color: t.mute, fontSize: 12 }}>{count}</Text>
      </View>
      {chevron ? <Text style={{ color: t.mute, marginLeft: 'auto' }}>{chevron}</Text> : null}
    </View>
  );
}

export function TasksScreen({ onOpenTask, initialArea }: { onOpenTask: (id: string) => void; initialArea?: string }) {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const wide = width >= SIDEBAR_MIN_WIDTH;
  const now = useNow(60_000);
  const tasks = useTasks();
  const projects = useProjectNames();
  const projectEntries = useRecordList('projects');
  const [area, setArea] = useAreaParam(initialArea, FILTER_AREAS);
  const [pickedProject, setProject] = useState<string | undefined>();
  const [priority, setPriority] = useState<(typeof PRIORITIES)[number]['value']>('any');
  const [text, setText] = useState('');
  const [showDone, setShowDone] = useState(false);
  const records = useRecords();
  const newTask = useNewTask();
  // Board or List, remembered on this device; until chosen: Board on wide windows, List on the phone.
  const [chosen, setChosen] = usePersistentFlag('tasks.view.chosen');
  const [boardFlag, setBoardFlag] = usePersistentFlag('tasks.view.board');
  const board = chosen ? boardFlag : wide;
  const setView = (v: 'board' | 'list') => {
    setChosen(true);
    setBoardFlag(v === 'board');
  };

  const counts = taskCounts(tasks, now, new Set(projectEntries.map((e) => String(e.fields.id))));
  const activeProjects = projectEntries.filter((e) => (e.fields.status ?? 'active') === 'active');
  // A picked project that is done, on hold or deleted (here or on another device) filters nothing.
  const project = activeProjects.some((e) => String(e.fields.id) === pickedProject) ? pickedProject : undefined;
  const filter = {
    area,
    project,
    priority: priority === 'any' ? undefined : priority,
    text,
  };
  const shown = tasks.filter((x) => matches(x, filter));
  const open = shown.filter((x) => x.status !== 'done');
  const done = doneRecently(shown, now);

  const byId = useMemo(() => new Map(tasks.map((x) => [x.id, x])), [tasks]);
  const move = (task: Task, col: Column) =>
    void records
      .update(task.id, (f) => withStatus(f, statusForColumn(col), dayKey(now)))
      .catch((e) => console.warn('Moving the task failed', e));

  // A new task takes the filtered area and project (not "All but Work", which is no area).
  const addNew = () => newTask({ area: area === NOT_WORK ? undefined : area, project }, onOpenTask);

  const row = (task: Task) => (
    <TaskListRow
      key={task.id}
      task={task}
      now={now}
      wide={width >= 900}
      projectName={task.project ? projects.get(task.project) : undefined}
      onOpen={onOpenTask}
    />
  );

  return (
    <ScrollView contentContainerStyle={[styles.content, { gap: t.space.md }]} keyboardShouldPersistTaps="handled">
      <View style={[styles.head, { gap: t.space.sm }]}>
        <TitleRow>
          <View style={{ flexShrink: 1 }}>
            <Text accessibilityRole="header" style={[t.type.largeTitle, { color: t.onWall }]}>
              Tasks
            </Text>
            <Text style={[styles.sub, { color: t.onWall2 }]}>
              {`${counts.open} open across ${plural(counts.projects, 'project')} · ${counts.overdue} overdue`}
            </Text>
          </View>
        </TitleRow>
        <View style={[styles.chips, { alignItems: 'center', gap: t.space.sm }]}>
          <Segmented
            size="small"
            accessibilityLabel="View"
            options={[
              { value: 'board', label: 'Board' },
              { value: 'list', label: 'List' },
            ]}
            value={board ? 'board' : 'list'}
            onChange={setView}
          />
          <Button label="New task" icon={<CheckCircle color="#ffffff" />} onPress={addNew} />
        </View>
      </View>

      <ConflictBanner />

      <View style={[styles.tiles, { gap: t.space.sm }]}>
        <StatTile label="Open" value={counts.open} icon={OpenIcon} color="#0A84FF" />
        <StatTile label="Due this week" value={counts.dueThisWeek} icon={WeekIcon} color="#0A84FF" />
        <StatTile label="Overdue" value={counts.overdue} icon={OverdueIcon} color="#FF3B30" />
        <StatTile label="Done this week" value={counts.doneThisWeek} icon={DoneIcon} color="#34C759" />
      </View>

      {/* One row of filters (owner's mockup 2026-12-14): areas, a project list, priority, and search. */}
      <View style={[styles.filters, { zIndex: 20 }]}>
        <FilterChip label="All areas" selected={!area} onPress={() => setArea(undefined)} />
        {FILTER_AREAS.map((a) => (
          <FilterChip key={a.id} label={a.name} selected={area === a.id} onPress={() => setArea(area === a.id ? undefined : a.id)} />
        ))}
        {activeProjects.length > 0 && (
          <Dropdown
            label={project ? (projects.get(project) ?? 'Project') : 'All projects'}
            active={!!project}
            value={project ?? ''}
            onChange={(v) => setProject(v || undefined)}
            items={[
              { value: '', label: 'All projects' },
              ...activeProjects.map((e) => {
                const name = String(e.fields.name ?? '');
                return {
                  value: String(e.fields.id),
                  label: name,
                  a11y: `Show only ${name}`,
                  // Personal or Work picture; an empty slot keeps names lined up when a project has neither.
                  icon: (
                    <View style={{ width: 20 }}>
                      <AreaPicture area={String(e.fields.area ?? '').toLowerCase() || undefined} size={20} />
                    </View>
                  ),
                };
              }),
            ]}
          />
        )}
        <Dropdown
          label={PRIORITIES.find((x) => x.value === priority)?.label ?? 'Any priority'}
          active={priority !== 'any'}
          role="radio"
          width={170}
          value={priority}
          onChange={setPriority}
          items={PRIORITIES.map((x) => ({ value: x.value, label: x.label }))}
        />
        <View style={styles.search}>
          <TextField accessibilityLabel="Search tasks" placeholder="Filter tasks" value={text} onChangeText={setText} />
        </View>
      </View>

      {board ? (
        <Board
          tasks={shown}
          byId={byId}
          now={now}
          wide={wide}
          projectName={(id) => (id ? projects.get(id) : undefined)}
          onOpen={onOpenTask}
          onNew={addNew}
          onMove={move}
        />
      ) : (
        <>
          {open.length === 0 && <Text style={[t.type.body, { color: t.onWall2 }]}>No open tasks</Text>}
          {GROUPS.map((g) => {
            const items = open.filter((x) => listGroup(x, now) === g.key);
            if (!items.length) return null;
            return (
              <View key={g.key} testID={`group-${g.key}`}>
                <GlassCard style={styles.group}>
                  <GroupHead title={g.title} count={items.length} color={g.color ?? t.mute} />
                  {items.map(row)}
                </GlassCard>
              </View>
            );
          })}

          {done.length > 0 && (
            <GlassCard style={styles.group}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Done in the last two weeks (${done.length})`}
                accessibilityState={{ expanded: showDone }}
                onPress={() => setShowDone(!showDone)}
              >
                <GroupHead title="Done in the last two weeks" count={done.length} color={t.mute} chevron={showDone ? '▾' : '▸'} />
              </Pressable>
              {showDone && done.map(row)}
            </GlassCard>
          )}
        </>
      )}

      <View style={[wide && styles.pair, { gap: t.space.md }]}>
        <View style={wide && styles.half}>
          <ListCard listId="quick-tasks" />
        </View>
        <View style={wide && styles.half}>
          <ListCard listId="to-buy" />
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 16,
    paddingBottom: 120,
    maxWidth: PAGE_MAX,
    width: '100%',
    alignSelf: 'center',
  },
  sub: { fontSize: 15, fontWeight: '600' },
  head: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  tiles: { flexDirection: 'row', flexWrap: 'wrap' },
  tile: { flexGrow: 1, flexBasis: 160, padding: 12, gap: 2 },
  tileRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 14 },
  tileIcon: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  tileValue: { fontSize: 26, fontWeight: '700' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  group: { paddingHorizontal: 14, paddingTop: 0, paddingBottom: 4 },
  groupHead: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 50 },
  count: { minWidth: 22, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  filters: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  search: { marginLeft: 'auto', width: 220, maxWidth: '100%' },
  pair: { flexDirection: 'row', alignItems: 'flex-start' },
  half: { flex: 1, minWidth: 0 },
});
