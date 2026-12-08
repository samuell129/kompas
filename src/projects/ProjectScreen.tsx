// One project (spec 8.6), in the spec's order: name, area, started, status, due, progress; Goal;
// Timeline; Tasks; Milestones; Budget; Notes. Choices save at once, typed text after a short pause
// (useRecordWriter). Lists (milestones, budget) are changed from the file's latest copy, so a change
// made on another device in the meantime is kept.
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { isRealDate } from '../days/dates';
import { useRecordWriter } from '../records/useRecordWriter';
import { useRecordById } from '../records/useRecords';
import { AREAS } from '../settings/sharedSettings';
import { useNewTask } from '../tasks/NewTask';
import { ChecklistText, Section, useTyped } from '../tasks/TaskScreen';
import { TaskRow } from '../tasks/TaskRow';
import { useTasks } from '../tasks/TasksScreen';
import { isBlocked, isOverdue, type Task } from '../tasks/task';
import { Button, Chip, Segmented, TextField } from '../ui/controls';
import { DateTimeField } from '../ui/DateTimeField';
import { TickCircle } from '../ui/HabitRows';
import { ProgressRing } from '../ui/ProgressRing';
import { useNow } from '../ui/useNow';
import { useTheme } from '../ui/useTheme';
import { budgetOf, budgetTotals, milestonesOf, money, projectProgress, tasksOf, toProject, type BudgetItem, type Milestone, type Project } from './project';
import { Timeline } from './Timeline';
import { timelineRows } from './timelineData';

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

type Nav = { onBack: () => void; onOpenTask: (id: string) => void };

export function ProjectScreen({ id, ...nav }: { id: string } & Nav) {
  const entry = useRecordById(id);
  const t = useTheme();
  if (!entry || entry.folder !== 'projects') {
    return (
      <View style={[styles.gone, { gap: t.space.md }]}>
        <Text style={[t.type.body, { color: t.onWall }]}>This project is gone</Text>
        <Button label="Back" variant="secondary" onPress={nav.onBack} />
      </View>
    );
  }
  return <ProjectForm key={id} project={toProject(entry)} {...nav} />;
}

function ProjectForm({ project: p, onOpenTask }: { project: Project } & Nav) {
  const t = useTheme();
  const now = useNow(60_000);
  const writer = useRecordWriter(p.id);
  const newTask = useNewTask();
  const all = useTasks();
  const byId = useMemo(() => new Map(all.map((x) => [x.id, x])), [all]);
  const mine = tasksOf(p, all);
  const progress = projectProgress(p, all);

  const [name, setName, nameGuard] = useTyped(p.name);
  const [goal, setGoal, goalGuard] = useTyped(p.goal ?? '');
  const [notes, setNotes, notesGuard] = useTyped(p.body);

  const setMilestones = (fn: (items: Milestone[]) => Milestone[]) => writer.change((f) => ({ ...f, milestones: fn(milestonesOf(f.milestones)) }));
  const setBudget = (fn: (items: BudgetItem[]) => BudgetItem[]) => writer.change((f) => ({ ...f, budget: fn(budgetOf(f.budget)) }));

  return (
    <ScrollView contentContainerStyle={[styles.content, { gap: t.space.md }]} keyboardShouldPersistTaps="handled">
      <View style={[styles.top, { gap: t.space.md }]}>
        <ProgressRing percent={progress.percent} size={56} stroke={6} />
        <TextField
          accessibilityLabel="Name"
          value={name}
          onChangeText={(v) => {
            setName(v);
            if (v.trim()) writer.type('name', v.trim()); // an emptied name is not saved
          }}
          onFocus={nameGuard.onFocus}
          onBlur={() => {
            nameGuard.onBlur();
            setName(name.trim() || p.name);
          }}
          containerStyle={{ flex: 1 }}
          style={styles.name}
        />
      </View>
      <Segmented accessibilityLabel="Status" options={STATUSES} value={p.status} onChange={(s) => void writer.change((f) => ({ ...f, status: s }))} />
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
          <DateTimeField label="Due" value={p.due} onChange={(v) => void writer.change((f) => ({ ...f, due: v }))} />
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
            writer.type('goal', v);
          }}
          style={{ minHeight: 60, textAlignVertical: 'top' }}
        />
      </Section>

      <Section title="Timeline">
        <Timeline data={timelineRows(p, all, now)} due={p.due} now={now} />
      </Section>

      <Section
        title="Tasks"
        right={<Button label="Add task" variant="secondary" onPress={() => newTask({ project: p.id, area: p.area }, onOpenTask)} />}>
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
            writer.typeBody(v);
          }}
          style={{ minHeight: 120, textAlignVertical: 'top' }}
        />
      </Section>
    </ScrollView>
  );
}

/** A typed date ("YYYY-MM-DD") saved when the box is left; an empty box clears it, a wrong one goes back. */
function DateText({ label, value, onSave }: { label: string; value?: string; onSave: (date: string | undefined) => void }) {
  const t = useTheme();
  const [text, setText, guard] = useTyped(value ?? '');
  const commit = () => {
    guard.onBlur();
    const next = text.trim();
    if (next === (value ?? '')) return;
    if (!next) onSave(undefined);
    else if (isRealDate(next)) onSave(next);
    else setText(value ?? '');
  };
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
    void change((list) => [...list, { name: n, ...(d ? { date: d } : {}), done: false }]);
  };

  return (
    <Section title="Milestones">
      {items.length === 0 && <Text style={[t.type.small, { color: t.mute }]}>No milestones yet</Text>}
      {items.map((m, i) => (
        <View key={i} style={styles.item}>
          <Pressable
            accessibilityRole="checkbox"
            accessibilityLabel={m.name}
            accessibilityState={{ checked: m.done }}
            hitSlop={6}
            onPress={() => void change((list) => list.map((x, j) => (j === i ? { ...x, done: !x.done } : x)))}>
            <TickCircle color={t.fill} checked={m.done} size={22} />
          </Pressable>
          <ChecklistText value={m.name} onSave={(text) => void change((list) => list.map((x, j) => (j === i ? { ...x, name: text } : x)))} />
          <DateText
            label={`Date of ${m.name}`}
            value={m.date}
            onSave={(d) => void change((list) => list.map((x, j) => (j === i ? { name: x.name, ...(d ? { date: d } : {}), done: x.done } : x)))}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Remove ${m.name}`}
            hitSlop={8}
            onPress={() => void change((list) => list.filter((_, j) => j !== i))}>
            <Text style={{ color: t.mute, fontSize: 18 }}>×</Text>
          </Pressable>
        </View>
      ))}
      <View style={styles.item}>
        <TextField accessibilityLabel="Milestone name" placeholder="New milestone" value={name} onChangeText={setName} onSubmitEditing={add} containerStyle={{ flex: 1 }} />
        <TextField accessibilityLabel="Milestone date" placeholder="YYYY-MM-DD" value={date} onChangeText={setDate} onSubmitEditing={add} containerStyle={{ width: 130 }} />
        <Button label="Add" accessibilityLabel="Add milestone" variant="secondary" disabled={!name.trim()} onPress={add} />
      </View>
      {error && <Text style={[t.type.small, { color: t.danger }]}>Not a date</Text>}
    </Section>
  );
}

function Budget({ items, currency, change }: { items: BudgetItem[]; currency: string; change: (fn: (items: BudgetItem[]) => BudgetItem[]) => Promise<void> }) {
  const t = useTheme();
  const [item, setItem] = useState('');
  const [price, setPrice] = useState('');
  const sums = budgetTotals({ budget: items } as Project);
  const parse = (v: string) => Number(v.replace(/\s/g, '').replace(',', '.'));

  const add = () => {
    const name = item.trim();
    const value = parse(price);
    if (!name || !Number.isFinite(value)) return;
    setItem('');
    setPrice('');
    void change((list) => [...list, { item: name, price: value, status: 'Planned' }]);
  };

  return (
    <Section title="Budget">
      {items.map((b, i) => (
        <View key={i} style={{ gap: 4 }}>
          <View style={styles.item}>
            <ChecklistText value={b.item} onSave={(text) => void change((list) => list.map((x, j) => (j === i ? { ...x, item: text } : x)))} />
            <PriceText
              label={`Price of ${b.item}`}
              value={b.price}
              parse={parse}
              onSave={(n) => void change((list) => list.map((x, j) => (j === i ? { ...x, price: n } : x)))}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Remove ${b.item}`}
              hitSlop={8}
              onPress={() => void change((list) => list.filter((_, j) => j !== i))}>
              <Text style={{ color: t.mute, fontSize: 18 }}>×</Text>
            </Pressable>
          </View>
          <Segmented
            size="small"
            accessibilityLabel={`Status of ${b.item}`}
            options={BUDGET_STATUSES}
            value={b.status}
            onChange={(s) => void change((list) => list.map((x, j) => (j === i ? { ...x, status: s } : x)))}
          />
        </View>
      ))}
      <View style={styles.item}>
        <TextField accessibilityLabel="Budget item" placeholder="New item" value={item} onChangeText={setItem} onSubmitEditing={add} containerStyle={{ flex: 1 }} />
        <TextField accessibilityLabel="Price" placeholder="Price" keyboardType="decimal-pad" value={price} onChangeText={setPrice} onSubmitEditing={add} containerStyle={{ width: 100 }} />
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

function PriceText({ label, value, parse, onSave }: { label: string; value: number; parse: (v: string) => number; onSave: (n: number) => void }) {
  const [text, setText, guard] = useTyped(String(value));
  const commit = () => {
    guard.onBlur();
    const n = parse(text);
    if (text.trim() && Number.isFinite(n) && n !== value) onSave(n);
    else setText(String(value));
  };
  return (
    <TextField
      accessibilityLabel={label}
      keyboardType="decimal-pad"
      value={text}
      onChangeText={setText}
      onFocus={guard.onFocus}
      onBlur={commit}
      onSubmitEditing={commit}
      containerStyle={{ width: 100 }}
    />
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 140, maxWidth: 900, width: '100%', alignSelf: 'center' },
  gone: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  top: { flexDirection: 'row', alignItems: 'center' },
  name: { fontSize: 20, fontWeight: '700' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  dates: { flexDirection: 'row', flexWrap: 'wrap' },
  date: { flexGrow: 1, flexBasis: 240, gap: 4 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sums: { flexDirection: 'row', flexWrap: 'wrap', paddingTop: 4 },
});
