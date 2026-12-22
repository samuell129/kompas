// One project (spec 8.6), in the spec's order: name, area, started, status, due, progress; Goal;
// Timeline; Tasks; Milestones; Budget; Notes. Choices save at once, typed text after a short pause
// (useRecordWriter). Lists (milestones, budget) are changed from the file's latest copy, so a change
// made on another device in the meantime is kept.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { IndexEntry } from '../data/fileIndex';
import { recordTitle } from '../records/RecordPicker';
import { UndoToast } from '../ui/UndoToast';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../ui/Pressable';
import { dayKey, isRealDate } from '../days/dates';
import { newUlid } from '../model/note';
import { useRecordWriter } from '../records/useRecordWriter';
import { useRecordById, useRecordList, useRecords } from '../records/useRecords';
import { FilesSection } from '../files/FilesSection';
import { forgetFiles } from '../files/owedFolders';
import { useNotesStore } from '../notes/NotesContext';
import { useFilesClient } from '../files/useFilesClient';
import type { RecordFields } from '../records/records';
import { AREAS } from '../settings/sharedSettings';
import { useNewTask } from '../tasks/NewTask';
import { ChecklistText, Section } from '../tasks/TaskScreen';
import { useTyped } from '../ui/useTyped';
import { TaskRow } from '../tasks/TaskRow';
import { useTasks } from '../tasks/TasksScreen';
import { dateOf, isBlocked, isOverdue, type Task } from '../tasks/task';
import { Button, Chip, Segmented, TextField } from '../ui/controls';
import { DateTimeField } from '../ui/DateTimeField';
import { TickCircle } from '../ui/HabitRows';
import { RemovedRow, usePendingRemove } from '../ui/PendingRemove';
import { ProgressRing } from '../ui/ProgressRing';
import { useNow } from '../ui/useNow';
import { usePageHide } from '../ui/usePageHide';
import { MissingRecord } from '../ui/MissingRecord';
import { useGrowingField } from '../ui/useGrowingField';
import { useTheme } from '../ui/useTheme';
import {
  budgetOf,
  budgetTotals,
  changeRow,
  milestonesOf,
  money,
  parsePrice,
  projectProgress,
  tasksOf,
  toProject,
  type BudgetItem,
  type Milestone,
  type Project,
  withIds,
  withProjectStatus,
} from './project';
import { Timeline } from './Timeline';
import { timelineRows } from './timelineData';
import { PAGE_MAX } from '@/src/ui/pageWidth';
import { PageScroll } from '../ui/PageScroll';
import { saveOrTell } from '../ui/notice';
import { shrink } from '../ui/press';

const STATUSES = [
  { value: 'active', label: 'Active' },
  { value: 'on hold', label: 'On hold' },
  { value: 'done', label: 'Done' },
] as const;

const BUDGET_STATUSES = [
  { value: 'Planned', label: 'Planned' },
  { value: 'Ordered', label: 'Ordered' },
  { value: 'Paid', label: 'Paid' },
] as const;

/** A row's key on screen: its id, or for a row from an older file (no id yet) its place and content. */
const rowKey = (x: { id?: string }, i: number) => x.id ?? `${i}:${JSON.stringify(x)}`;

type TaskGroup = 'overdue' | 'blocked' | 'upcoming' | 'nodate' | 'done';
const GROUPS: { key: TaskGroup; title: string }[] = [
  { key: 'overdue', title: 'Overdue' },
  { key: 'blocked', title: 'Blocked' },
  { key: 'upcoming', title: 'Upcoming' },
  { key: 'nodate', title: 'No date' },
  { key: 'done', title: 'Done' },
];

function groupOf(task: Task, byId: Map<string, Task>, now: Date): TaskGroup {
  if (task.status === 'done') return 'done';
  if (isOverdue(task, now)) return 'overdue';
  if (isBlocked(task, byId)) return 'blocked';
  return task.due || task.planned ? 'upcoming' : 'nodate';
}

type Nav = {
  onBack: () => void;
  onOpenTask: (id: string) => void;
  /** Opens a note that belongs to the project. */
  onOpenRecord: (e: IndexEntry) => void;
};

export function ProjectScreen({ id, ...nav }: { id: string } & Nav) {
  const entry = useRecordById(id);
  if (!entry || entry.folder !== 'projects') {
    return <MissingRecord what="project" onBack={nav.onBack} />;
  }
  return <ProjectForm key={id} project={toProject(entry)} fields={entry.fields} {...nav} />;
}

function ProjectForm({ project: p, fields, onBack, onOpenTask, onOpenRecord }: { project: Project; fields: RecordFields } & Nav) {
  const t = useTheme();
  const now = useNow(60_000);
  const writer = useRecordWriter(p.id);
  const newTask = useNewTask();
  const all = useTasks();
  const byId = useMemo(() => new Map(all.map((x) => [x.id, x])), [all]);
  const mine = tasksOf(p, all);
  const progress = projectProgress(p, all);

  const [name, setName, nameGuard, nameBase] = useTyped(p.name);
  const grow = useGrowingField(name);
  const [goal, setGoal, goalGuard, goalBase] = useTyped(p.goal ?? '');
  const [notes, setNotes, notesGuard, notesBase] = useTyped(p.body);

  // Rows are changed by their id in the file's latest copy (rows without one get one on writing).
  const setMilestones = (fn: (items: Milestone[]) => Milestone[]) =>
    writer.change((f) => ({ ...f, milestones: withIds(fn(milestonesOf(f.milestones))) }));
  const setBudget = (fn: (items: BudgetItem[]) => BudgetItem[]) =>
    writer.change((f) => ({ ...f, budget: withIds(fn(budgetOf(f.budget))) }));

  const records = useRecords();
  // Notes moved here from the Inbox (Move to) or given this project.
  const allNotes = useRecordList('notes');
  const linkedNotes = allNotes.filter((e) => e.fields.project === p.id);
  const [deleting, setDeleting] = useState(false);
  const files = useFilesClient();
  const store = useNotesStore();
  const removeProject = () => records.remove(p.id).then((gone) => forgetFiles(store, 'projects', p.id, gone));

  // Leaving the screen while the Undo toast is up deletes the project then, as for a task.
  const deletingRef = useRef(false);
  useEffect(() => {
    deletingRef.current = deleting;
  }, [deleting]);
  useEffect(
    () => () => {
      if (deletingRef.current) void saveOrTell('Project not deleted', removeProject);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once, when the screen closes
    [records, p.id],
  );

  return (
    <View style={styles.fill}>
      <PageScroll title={name} contentContainerStyle={[styles.content, { gap: t.space.md }]} keyboardShouldPersistTaps="handled">
        <View style={[styles.top, { gap: t.space.md }]}>
          <ProgressRing percent={progress.percent} size={56} stroke={6} />
          <TextField
            accessibilityLabel="Name"
            value={name}
            // A long name wraps; it stays one line of text, as a task's title does.
            multiline
            submitBehavior="blurAndSubmit"
            onChangeText={(raw) => {
              const v = raw.replace(/\s*\r?\n\s*/g, ' ');
              setName(v);
              if (v.trim()) writer.type('name', v.trim(), nameBase); // an emptied name is not saved
            }}
            onFocus={nameGuard.onFocus}
            onBlur={() => {
              nameGuard.onBlur();
              setName(name.trim() || p.name);
            }}
            {...grow}
            containerStyle={{ flex: 1 }}
            style={styles.name}
          />
        </View>
        <Segmented
          accessibilityLabel="Status"
          options={STATUSES}
          value={p.status}
          onChange={(s) => void writer.change((f) => withProjectStatus(f, s, dayKey(new Date())))}
        />
        <View style={styles.chips}>
          {AREAS.map((a) => (
            <Chip
              key={a.id}
              label={a.name}
              selected={p.area === a.id}
              onPress={() => void writer.change((f) => ({ ...f, area: p.area === a.id ? undefined : a.id }))}
            />
          ))}
        </View>
        <View style={[styles.dates, { gap: t.space.md }]}>
          <View style={styles.date}>
            <Text style={[t.type.small, { color: t.onWall2 }]}>Started</Text>
            <DateTimeField label="Started" value={p.start} onChange={(v) => void writer.change((f) => ({ ...f, start: v }))} />
          </View>
          <View style={styles.date}>
            <Text style={[t.type.small, { color: t.onWall2 }]}>Due</Text>
            <DateText label="Due" value={p.due ? dateOf(p.due) : undefined} onSave={(v) => void writer.change((f) => ({ ...f, due: v }))} />
          </View>
        </View>

        <Section title="Goal">
          <TextField
            accessibilityLabel="Goal"
            placeholder="What does done look like?"
            multiline
            value={goal}
            onFocus={goalGuard.onFocus}
            onBlur={goalGuard.onBlur}
            onChangeText={(v) => {
              setGoal(v);
              writer.type('goal', v, goalBase);
            }}
            style={{ minHeight: 60, textAlignVertical: 'top' }}
          />
        </Section>

        <Section title="Timeline">
          <Timeline data={timelineRows(p, all, now)} now={now} onOpenTask={onOpenTask} />
        </Section>

        <Section
          title="Tasks"
          right={<Button label="Add task" variant="secondary" onPress={() => newTask({ project: p.id, area: p.area }, onOpenTask)} />}
        >
          {mine.length === 0 && <Text style={[t.type.small, { color: t.mute }]}>No tasks yet</Text>}
          {GROUPS.map((g) => {
            const items = mine.filter((x) => groupOf(x, byId, now) === g.key);
            if (!items.length) return null;
            return (
              <View key={g.key} testID={`project-group-${g.key}`} style={{ gap: 2 }}>
                <Text style={[t.type.small, { color: g.key === 'overdue' ? t.danger : t.mute, fontWeight: '600' }]}>
                  {`${g.title} (${items.length})`}
                </Text>
                {items.map((x) => (
                  <TaskRow key={x.id} task={x} now={now} onOpen={onOpenTask} />
                ))}
              </View>
            );
          })}
        </Section>

        <Milestones items={p.milestones} change={setMilestones} />
        <Budget items={p.budget} currency={p.currency} change={setBudget} />

        {linkedNotes.length > 0 && (
          <Section title="Linked notes">
            {linkedNotes.map((e) => (
              <Pressable
                key={e.localId}
                accessibilityRole="button"
                accessibilityLabel={`Open ${recordTitle(e)}`}
                onPress={() => onOpenRecord(e)}
                style={({ pressed }) => [styles.link, shrink(pressed)]}
              >
                <Text numberOfLines={1} style={[t.type.body, { color: t.link }]}>
                  {recordTitle(e)}
                </Text>
              </Pressable>
            ))}
          </Section>
        )}

        <Section title="Notes">
          <TextField
            accessibilityLabel="Notes"
            placeholder="Notes"
            multiline
            value={notes}
            onFocus={notesGuard.onFocus}
            onBlur={notesGuard.onBlur}
            onChangeText={(v) => {
              setNotes(v);
              writer.typeBody(v, notesBase);
            }}
            style={{ minHeight: 120, textAlignVertical: 'top' }}
          />
        </Section>
        <FilesSection owner="projects" id={p.id} fields={fields} client={files} onChange={(fn) => records.update(p.id, fn)} />
        <Button label="Delete project" variant="danger" disabled={deleting} onPress={() => setDeleting(true)} />
      </PageScroll>
      {deleting && (
        <UndoToast
          message="Project deleted"
          onUndo={() => setDeleting(false)}
          onDone={() => {
            setDeleting(false);
            deletingRef.current = false;
            void saveOrTell('Project not deleted', removeProject).then(onBack);
          }}
        />
      )}
    </View>
  );
}

/** A typed date ("YYYY-MM-DD") saved when the box is left; an empty box clears it, a wrong one goes back. */
export function DateText({ label, value, onSave }: { label: string; value?: string; onSave: (date: string | undefined) => void }) {
  const t = useTheme();
  const [text, setText, guard] = useTyped(value ?? '');
  /** Saves a cleared box or a real date; false for anything else. */
  const save = () => {
    const next = text.trim();
    if (next === (value ?? '')) return true;
    if (next && !isRealDate(next)) return false;
    onSave(next || undefined);
    return true;
  };
  const commit = () => {
    guard.onBlur();
    if (!save()) setText(value ?? '');
  };
  usePageHide(save);
  return (
    <TextField
      accessibilityLabel={label}
      placeholder="YYYY-MM-DD"
      value={text}
      onChangeText={setText}
      onFocus={guard.onFocus}
      onBlur={commit}
      onSubmitEditing={commit}
      containerStyle={{ width: 130 }}
      style={{ color: t.ink }}
    />
  );
}

function Milestones({ items, change }: { items: Milestone[]; change: (fn: (items: Milestone[]) => Milestone[]) => Promise<void> }) {
  const t = useTheme();
  const [name, setName] = useState('');
  const [date, setDate] = useState('');
  const [error, setError] = useState(false);
  const removals = usePendingRemove();

  const add = () => {
    const n = name.trim();
    const d = date.trim();
    if (!n) return;
    if (d && !isRealDate(d)) {
      setError(true);
      return;
    }
    setError(false);
    setName('');
    setDate('');
    void change((list) => [...list, { id: newUlid(), name: n, ...(d ? { date: d } : {}), done: false }]);
  };

  return (
    <Section title="Milestones">
      {items.length === 0 && <Text style={[t.type.small, { color: t.mute }]}>No milestones yet</Text>}
      {items.map((m, i) => {
        const rowId = rowKey(m, i);
        const edit = (fn: (x: Milestone) => Milestone | null) => void change((list) => changeRow(list, m, fn));
        if (removals.removing(rowId)) return <RemovedRow key={rowId} label={m.name} onUndo={() => removals.undo(rowId)} />;
        return (
          <View key={rowId} style={styles.item}>
            <Pressable
              accessibilityRole="checkbox"
              accessibilityLabel={m.name}
              accessibilityState={{ checked: m.done }}
              hitSlop={6}
              onPress={() => edit((x) => ({ ...x, done: !x.done }))}
            >
              <TickCircle color={t.fill} checked={m.done} size={22} />
            </Pressable>
            <ChecklistText value={m.name} onSave={(text) => edit((x) => ({ ...x, name: text }))} />
            <DateText
              label={`Date of ${m.name}`}
              value={m.date}
              onSave={(d) => edit((x) => ({ ...(x.id ? { id: x.id } : {}), name: x.name, ...(d ? { date: d } : {}), done: x.done }))}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Remove ${m.name}`}
              hitSlop={8}
              onPress={() => removals.remove(rowId, () => edit(() => null))}
            >
              <Text style={{ color: t.mute, fontSize: 18 }}>×</Text>
            </Pressable>
          </View>
        );
      })}
      <View style={[styles.item, { flexWrap: 'wrap' }]}>
        <TextField
          accessibilityLabel="Milestone name"
          placeholder="New milestone"
          value={name}
          onChangeText={setName}
          onSubmitEditing={add}
          containerStyle={{ flexGrow: 1, flexShrink: 1, flexBasis: 90, minWidth: 0 }}
        />
        <TextField
          accessibilityLabel="Milestone date"
          placeholder="YYYY-MM-DD"
          value={date}
          onChangeText={setDate}
          onSubmitEditing={add}
          containerStyle={{ width: 130 }}
        />
        <Button label="Add" accessibilityLabel="Add milestone" variant="secondary" disabled={!name.trim()} onPress={add} />
      </View>
      {error && <Text style={[t.type.small, { color: t.danger }]}>Not a date</Text>}
    </Section>
  );
}

function Budget({
  items,
  currency,
  change,
}: {
  items: BudgetItem[];
  currency: string;
  change: (fn: (items: BudgetItem[]) => BudgetItem[]) => Promise<void>;
}) {
  const t = useTheme();
  const [item, setItem] = useState('');
  const [price, setPrice] = useState('');
  const removals = usePendingRemove();
  const sums = budgetTotals({ budget: items } as Project);

  const add = () => {
    const name = item.trim();
    const value = parsePrice(price);
    if (!name || !Number.isFinite(value)) return;
    setItem('');
    setPrice('');
    void change((list) => [...list, { id: newUlid(), item: name, price: value, status: 'Planned' }]);
  };

  return (
    <Section title="Budget">
      {items.map((b, i) => {
        const rowId = rowKey(b, i);
        const edit = (fn: (x: BudgetItem) => BudgetItem | null) => void change((list) => changeRow(list, b, fn));
        if (removals.removing(rowId)) return <RemovedRow key={rowId} label={b.item} onUndo={() => removals.undo(rowId)} />;
        return (
          <View key={rowId} style={{ gap: 4 }}>
            <View style={styles.item}>
              <ChecklistText value={b.item} onSave={(text) => edit((x) => ({ ...x, item: text }))} />
              <PriceText
                label={`Price of ${b.item}`}
                value={b.price}
                parse={parsePrice}
                onSave={(n) => edit((x) => ({ ...x, price: n }))}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Remove ${b.item}`}
                hitSlop={8}
                onPress={() => removals.remove(rowId, () => edit(() => null))}
              >
                <Text style={{ color: t.mute, fontSize: 18 }}>×</Text>
              </Pressable>
            </View>
            <Segmented
              size="small"
              accessibilityLabel={`Status of ${b.item}`}
              options={BUDGET_STATUSES}
              value={b.status}
              onChange={(s) => edit((x) => ({ ...x, status: s }))}
            />
          </View>
        );
      })}
      <View style={styles.item}>
        <TextField
          accessibilityLabel="Budget item"
          placeholder="New item"
          value={item}
          onChangeText={setItem}
          onSubmitEditing={add}
          containerStyle={{ flex: 1 }}
        />
        <TextField
          accessibilityLabel="Price"
          placeholder="Price"
          keyboardType="decimal-pad"
          value={price}
          onChangeText={setPrice}
          onSubmitEditing={add}
          containerStyle={{ width: 100 }}
        />
        <Button label="Add" accessibilityLabel="Add to budget" variant="secondary" disabled={!item.trim() || !price.trim()} onPress={add} />
      </View>
      {items.length > 0 && (
        <View style={[styles.sums, { gap: t.space.md }]}>
          <Text style={[t.type.body, { color: t.ink, fontWeight: '600' }]}>{`Total ${money(sums.total, currency)}`}</Text>
          <Text style={[t.type.body, { color: t.mute }]}>{`Paid ${money(sums.paid, currency)}`}</Text>
          <Text style={[t.type.body, { color: t.ink }]}>{`Left ${money(sums.left, currency)}`}</Text>
        </View>
      )}
    </Section>
  );
}

function PriceText({
  label,
  value,
  parse,
  onSave,
}: {
  label: string;
  value: number;
  parse: (v: string) => number;
  onSave: (n: number) => void;
}) {
  const t = useTheme();
  const [text, setText, guard] = useTyped(String(value));
  const [error, setError] = useState(false);
  const save = () => {
    const n = parse(text);
    if (!Number.isFinite(n)) return false;
    if (n !== value) onSave(n);
    return true;
  };
  const commit = () => {
    guard.onBlur();
    // A typed number that is not one stays in the box with a note, so it can be fixed.
    setError(!save());
  };
  usePageHide(save);
  return (
    <View style={{ width: 100, gap: 2 }}>
      <TextField
        accessibilityLabel={label}
        keyboardType="decimal-pad"
        value={text}
        onChangeText={(v) => {
          setText(v);
          setError(false);
        }}
        onFocus={guard.onFocus}
        onBlur={commit}
        onSubmitEditing={commit}
      />
      {error && <Text style={[t.type.small, { color: t.danger }]}>Not a number</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  link: { minHeight: 36, justifyContent: 'center' },
  content: { padding: 16, paddingBottom: 140, maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center' },
  top: { flexDirection: 'row', alignItems: 'center' },
  name: { fontSize: 20, fontWeight: '700' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  dates: { flexDirection: 'row', flexWrap: 'wrap' },
  date: { flexGrow: 1, flexShrink: 1, flexBasis: 240, gap: 4 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sums: { flexDirection: 'row', flexWrap: 'wrap', paddingTop: 4 },
});
