// Tasks (spec 8.5): the page header with its facts line (phase 2), filters, the tasks by area, by when they
// are due (List) or by status (Board), and the Quick tasks and To buy lists at the bottom.
import { PageHeader, facts } from '../ui/PageHeader';
import { useAreaParam } from '../areas/useAreaParam';
import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { usePane, useWindowSize } from '../ui/useWindowSize';
import { Pressable } from '../ui/Pressable';
import { useRecordList, useRecords } from '../records/useRecords';
import { AREAS } from '../settings/sharedSettings';
import { Segmented, TextField } from '../ui/controls';
import { Dropdown } from '../ui/Dropdown';
import { CheckCircle, FilterChip } from '../ui/FilterChip';
import { FilterStrip } from '../ui/FilterStrip';
import { ConflictBanner } from '../ui/ConflictBanner';
import { SIDEBAR_MIN_WIDTH } from '../ui/GlassTabBar';
import { GlassCard } from '../ui/glass';
import { useNow } from '../ui/useNow';
import { LongList } from '../ui/LongList';
import { useTheme } from '../ui/useTheme';
import { Board } from './Board';
import { ByArea } from './ByArea';
import { statusForColumn } from './drag';
import { ListCard } from './ListCard';
import { useNewTask } from './NewTask';
import { AreaPicture } from './TaskRow';
import { TaskListRow } from './TaskCard';
import { DeleteRepeating } from './DeleteRepeating';
import { nextDate } from './repeating';
import { inWhen, TaskTiles, type When } from './TaskTiles';
import { useTaskView } from './useTaskView';
import { removeTask, setStatus } from './tickTask';
import { SwipeRow } from '../ui/SwipeRow';
import { useNotesStore } from '../notes/NotesContext';
import { dayKey } from '../days/dates';
import { NOT_WORK, doneRecently, listGroup, matches, taskCounts, toTask, type Column, type ListGroup, type Task } from './task';
import { PAGE_MAX } from '@/src/ui/pageWidth';
import { PageScroll } from '../ui/PageScroll';
import { usePhoneTop } from '../ui/phoneTop';

const GROUPS: { key: ListGroup; title: string; color?: string }[] = [
  { key: 'overdue', title: 'Overdue', color: '#FF3B30' },
  { key: 'today', title: 'Today', color: '#0A84FF' },
  { key: 'week', title: 'This week', color: '#FF9500' },
  { key: 'later', title: 'Later' },
  { key: 'nodate', title: 'No date' },
];

/** A List card. Not in the style sheet: there the card's own padding, set inline, would win on the web. */
const GROUP = { paddingHorizontal: 14, paddingTop: 0, paddingBottom: 4 };

/** From here two areas stand side by side. */
const TWO_AREAS = 1000;

/** White reads on both, in light and dark. */
const SWIPE_DONE = '#13773a';
const SWIPE_DELETE = '#c80014';

const PRIORITIES = [
  { value: 'any', label: 'Any priority' },
  { value: 'high', label: 'High' },
  { value: 'normal', label: 'Normal' },
  { value: 'low', label: 'Low' },
] as const;

/** The area filters (owner's mockup 2026-12-14): All but Work, then each area. */
const FILTER_AREAS = [{ id: NOT_WORK, name: 'All but Work' }, ...AREAS];

/** Projects by id, for the name shown on each task. */
export function useProjectNames(): Map<string, string> {
  const entries = useRecordList('projects');
  return useMemo(() => new Map(entries.map((e) => [String(e.fields.id), String(e.fields.name ?? e.path)])), [entries]);
}

export function useTasks(): Task[] {
  const entries = useRecordList('tasks');
  return useMemo(() => entries.map(toTask), [entries]);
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

export function TasksScreen({
  onOpenTask,
  initialArea,
  view: taskView,
}: {
  onOpenTask: (id: string) => void;
  initialArea?: string;
  /** From the page around it, which leaves the board the whole sheet. */
  view?: ReturnType<typeof useTaskView>;
}) {
  const t = useTheme();
  const { width } = useWindowSize();
  const wide = width >= SIDEBAR_MIN_WIDTH;
  const now = useNow(60_000);
  const tasks = useTasks();
  const projects = useProjectNames();
  const projectEntries = useRecordList('projects');
  const [area, setArea] = useAreaParam(initialArea, FILTER_AREAS);
  const [pickedProject, setProject] = useState<string | undefined>();
  const [priority, setPriority] = useState<(typeof PRIORITIES)[number]['value']>('any');
  const [text, setText] = useState('');
  const [searching, setSearching] = useState(false); // the phone's field, opened by its button
  const [onlyRepeating, setOnlyRepeating] = useState(false);
  const [showDone, setShowDone] = useState(false);
  const records = useRecords();
  const store = useNotesStore();
  /** A repeating task swiped to the left: only this one, or all? */
  const [asking, setAsking] = useState<string | null>(null);
  const newTask = useNewTask();
  const [ownView, setOwnView] = useTaskView();
  const [view, setView] = taskView ?? [ownView, setOwnView];
  const phone = usePhoneTop() !== null;
  const column = usePane()?.kind === 'list';
  /** The phone and the list column: counters and round buttons instead of a facts line and rows of filters. */
  const compact = phone || column;
  const [when, setWhen] = useState<When>('all');
  const [filtering, setFiltering] = useState(false);

  const counts = taskCounts(tasks, now, new Set(projectEntries.map((e) => String(e.fields.id))));
  const activeProjects = projectEntries.filter((e) => (e.fields.status ?? 'active') === 'active');
  // A picked project that is done, on hold or deleted (here or on another device) filters nothing.
  const project = activeProjects.some((e) => String(e.fields.id) === pickedProject) ? pickedProject : undefined;
  // The filter is there only when some task repeats.
  const anyRepeating = tasks.some((x) => x.status !== 'done' && x.repeat);
  const filter = {
    area,
    project,
    priority: priority === 'any' ? undefined : priority,
    text,
    repeating: onlyRepeating && anyRepeating,
  };
  const shown = tasks.filter((x) => matches(x, filter));
  // A filter that is on is always seen: the row stays while it holds one.
  const filtered = !!area || !!project || priority !== 'any' || filter.repeating;
  const openAll = shown.filter((x) => x.status !== 'done');
  const tiles = compact && view !== 'board';
  const open = tiles ? openAll.filter((x) => inWhen(x, when, now)) : openAll;
  const done = doneRecently(shown, now);

  const byId = useMemo(() => new Map(tasks.map((x) => [x.id, x])), [tasks]);
  const move = (task: Task, col: Column) => void setStatus(records, task, statusForColumn(col), now, { message: 'Task not moved' });

  // A new task takes the filtered area and project (not "All but Work", which is no area).
  const addNew = () => newTask({ area: area === NOT_WORK ? undefined : area, project }, onOpenTask);

  type Place = { byArea?: boolean; alone?: boolean; first?: boolean };
  const listRow = (task: Task, { byArea, alone, first }: Place) => (
    <TaskListRow
      key={task.id}
      task={task}
      now={now}
      noArea={byArea}
      noLine={first}
      side={byArea && wide}
      wide={width >= 1240 && (!byArea || !!alone)} // below that its fixed columns leave the title no room
      projectName={task.project ? projects.get(task.project) : undefined}
      onOpen={onOpenTask}
    />
  );
  // The phone: right is Done (or open again), left is Delete. On the board a pull moves between columns.
  const row = (task: Task, place: Place = {}) => {
    if (wide) return listRow(task, place);
    const done = task.status === 'done';
    const repeats = !done && !!nextDate({ ...task }, dayKey(now));
    return (
      <SwipeRow
        key={task.id}
        right={{
          label: done ? 'Not done' : 'Done',
          icon: done ? ['arrow.uturn.backward', 'undo'] : ['checkmark', 'check'],
          color: SWIPE_DONE,
          run: () => setStatus(records, task, done ? 'open' : 'done', now, { undo: true }),
        }}
        left={{
          label: 'Delete',
          icon: ['trash', 'delete'],
          color: SWIPE_DELETE,
          asks: repeats,
          run: async () => {
            if (!repeats) return removeTask(records, store, task.id);
            setAsking(task.id);
            return false;
          },
        }}
      >
        {listRow(task, place)}
      </SwipeRow>
    );
  };

  const filters = (
    <>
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
      {anyRepeating && <FilterChip label="↻ Repeating" selected={onlyRepeating} onPress={() => setOnlyRepeating(!onlyRepeating)} />}
    </>
  );
  const views = [
    { value: 'area', label: 'By area' },
    { value: 'list', label: 'List' },
    { value: 'board', label: 'Board' },
  ] as const;
  const toggleSearch = () => {
    setSearching(!searching);
    setText(''); // no filter that cannot be seen
  };
  const search = (
    <TextField autoFocus={compact} accessibilityLabel="Search tasks" placeholder="Filter tasks" value={text} onChangeText={setText} />
  );

  return (
    <PageScroll contentContainerStyle={[styles.content, { gap: t.space.md }]} keyboardShouldPersistTaps="handled">
      <PageHeader
        title="Tasks"
        facts={
          tiles
            ? undefined
            : facts(
                [
                  [counts.open, 'open'],
                  [counts.overdue, 'overdue', true],
                  [counts.dueThisWeek, 'due this week'],
                  [phone ? 0 : counts.doneThisWeek, 'done this week'],
                ],
                'No open tasks',
              )
        }
        action={{
          label: 'New task',
          icon: <CheckCircle color="#ffffff" />,
          onPress: addNew,
          phone: { in: 'new', name: 'Task', icon: ['task_alt', 'checkmark.circle'] },
        }}
        links={[
          { label: 'Search', onPress: toggleSearch, phone: { in: 'top', icon: ['search', 'magnifyingglass'] }, phoneOnly: true },
          {
            label: 'Filter',
            onPress: () => setFiltering(!filtering),
            phone: { in: 'top', icon: ['filter_list', 'line.3.horizontal.decrease'] },
            phoneOnly: true,
          },
        ]}
      >
        {!compact && <Segmented size="small" accessibilityLabel="View" options={views} value={view} onChange={setView} />}
      </PageHeader>

      <ConflictBanner />

      {tiles && <TaskTiles tasks={openAll} now={now} when={when} onChange={setWhen} />}

      {/* One row of filters (owner's mockup 2026-12-14): areas, a project list, priority, and search. On the phone
          the row swipes and the search has its own line. */}
      {wide ? (
        <View style={[styles.filters, { zIndex: 20 }]}>
          {filters}
          <View style={styles.search}>{search}</View>
        </View>
      ) : (
        <>
          {(!compact || filtering || filtered || view === 'board') && (
            <FilterStrip chosen={area}>
              {compact && (
                <>
                  <Dropdown
                    label={views.find((v) => v.value === view)!.label}
                    active={false}
                    role="radio"
                    width={150}
                    value={view}
                    onChange={setView}
                    items={[...views]}
                  />
                  <View style={[styles.divider, { backgroundColor: t.line }]} />
                </>
              )}
              {filters}
            </FilterStrip>
          )}
          {(!compact || searching) && search}
        </>
      )}

      {view === 'board' ? (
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
          {/* The header already says when nothing is open; here only a filter can hide them. */}
          {open.length === 0 && counts.open > 0 && (
            <Text style={[t.type.body, { color: t.onWall2 }]}>No open tasks match these filters</Text>
          )}
          {view === 'area' && <ByArea tasks={open} two={width >= TWO_AREAS} row={(task, place) => row(task, { byArea: true, ...place })} />}
          {view === 'list' &&
            GROUPS.map((g) => {
              const items = open.filter((x) => listGroup(x, now) === g.key);
              if (!items.length) return null;
              return (
                <View key={g.key} testID={`group-${g.key}`}>
                  <GlassCard style={GROUP}>
                    <GroupHead title={g.title} count={items.length} color={g.color ?? t.mute} />
                    <LongList items={items} row={(x) => row(x)} what={g.title} />
                  </GlassCard>
                </View>
              );
            })}

          {done.length > 0 && (
            <GlassCard style={GROUP}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Done in the last two weeks (${done.length})`}
                accessibilityState={{ expanded: showDone }}
                onPress={() => setShowDone(!showDone)}
              >
                <GroupHead title="Done in the last two weeks" count={done.length} color={t.mute} chevron={showDone ? '▾' : '▸'} />
              </Pressable>
              {showDone && <LongList items={done} row={(x) => row(x)} what="Done" />}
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
      {asking && <DeleteRepeating id={asking} now={now} onClose={() => setAsking(null)} />}
    </PageScroll>
  );
}

const styles = StyleSheet.create({
  divider: { width: StyleSheet.hairlineWidth * 2, height: 24, marginTop: 4 },
  content: {
    padding: 16,
    paddingBottom: 120,
    maxWidth: PAGE_MAX,
    width: '100%',
    alignSelf: 'center',
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  groupHead: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 50 },
  count: { minWidth: 22, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  filters: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  search: { marginLeft: 'auto', width: 220, maxWidth: '100%' },
  pair: { flexDirection: 'row', alignItems: 'flex-start' },
  half: { flex: 1, minWidth: 0 },
});
