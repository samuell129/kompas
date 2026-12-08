// The Today screen's cards (spec 8.3), after obsidian_glass views/day.js. Ticks save at once
// (writer.set); typed text and numbers save once typing pauses (writer.type), and also when the
// screen closes or moves to another day.
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { habitKey, howKey, isDone, journalKey, vitaminKey, type DayFields } from '../days/dayFields';
import type { DayWriter } from '../days/useDay';
import type { Habit, JournalQuestion } from '../settings/sharedSettings';
import { Card } from '../ui/Card';
import { dayKey } from '../days/dates';
import { useNewTask } from '../tasks/NewTask';
import { TaskRow } from '../tasks/TaskRow';
import { useProjectNames, useTasks } from '../tasks/TasksScreen';
import { dateOf, listGroup, type Task } from '../tasks/task';
import { Button, TextField } from '../ui/controls';
import { useNow } from '../ui/useNow';
import { HabitRing } from '../ui/HabitRing';
import { HabitRows, TickCircle } from '../ui/HabitRows';
import { useTheme } from '../ui/appearance';

export interface DayProps {
  dateKey: string;
  fields: DayFields | null;
  writer: DayWriter;
}

const text = (v: unknown): string => (v === undefined || v === null ? '' : String(v));

/** The habit's tick for a card's title row. */
function HabitTick({ habit, fields, writer }: { habit: Habit | undefined } & Omit<DayProps, 'dateKey'>) {
  if (!habit) return null;
  const checked = isDone(fields, habit.id);
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={habit.name}
      accessibilityState={{ checked }}
      hitSlop={8}
      onPress={() => writer.set(habitKey(habit.id), !checked)}
      style={({ pressed }) => pressed && { opacity: 0.6 }}>
      <TickCircle color={habit.color} checked={checked} size={26} />
    </Pressable>
  );
}

function Label({ children }: { children: string }) {
  const t = useTheme();
  return <Text style={[t.type.small, styles.label, { color: t.mute }]}>{children}</Text>;
}

/** Shows the stored value; while focused, what is typed wins (a sync arriving mid-typing doesn't overwrite it). */
function useTypedValue(stored: string) {
  const [value, setValue] = useState(stored);
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setValue(stored);
  }, [stored]);
  return {
    value,
    setValue,
    onFocus: () => (focused.current = true),
    onBlur: () => (focused.current = false),
  };
}

function DayText({
  field,
  label,
  placeholder,
  fields,
  writer,
  rows = 2,
}: { field: string; label: string; placeholder?: string; rows?: number } & Omit<DayProps, 'dateKey'>) {
  const v = useTypedValue(text(fields?.[field]));
  return (
    <TextField
      accessibilityLabel={label}
      placeholder={placeholder}
      multiline
      value={v.value}
      onFocus={v.onFocus}
      onBlur={v.onBlur}
      onChangeText={(s) => {
        v.setValue(s);
        writer.type(field, s.trim() ? s : '');
      }}
      style={{ minHeight: rows * 22 + 16, textAlignVertical: 'top' }}
    />
  );
}

/** A number box: "80,5" and "80.5" both save 80.5; empty removes the field; anything else waits. */
function DayNumber({ field, label, unit, fields, writer }: { field: string; label: string; unit: string } & Omit<DayProps, 'dateKey'>) {
  const v = useTypedValue(text(fields?.[field]));
  return (
    <View style={styles.metric}>
      <Label>{label}</Label>
      <TextField
        accessibilityLabel={`${label} (${unit})`}
        placeholder={unit}
        keyboardType="decimal-pad"
        inputMode="decimal"
        value={v.value}
        onFocus={v.onFocus}
        onBlur={v.onBlur}
        onChangeText={(s) => {
          v.setValue(s);
          const clean = s.trim().replace(',', '.');
          if (!clean) return writer.type(field, '');
          const n = Number(clean);
          if (Number.isFinite(n) && n >= 0) writer.type(field, n);
        }}
      />
    </View>
  );
}

export function HabitsCard({ dateKey, fields, habits, isToday }: DayProps & { habits: Habit[]; isToday: boolean }) {
  const t = useTheme();
  const active = habits.filter((h) => !h.retired);
  const done = active.filter((h) => isDone(fields, h.id)).length;
  return (
    <Card
      title={isToday ? 'Today' : 'Habits'}
      right={<Text style={[t.type.small, { color: t.mute }]}>{`${done} of ${active.length}`}</Text>}>
      <View style={[styles.ring, { marginBottom: t.space.md }]}>
        <HabitRing habits={habits} fields={fields} size={118} stroke={12} label={`${done}/${active.length}`} />
        <Text style={[t.type.small, { color: t.mute }]}>habits done</Text>
      </View>
      <HabitRows dateKey={dateKey} />
    </Card>
  );
}

export function VerseCard({ fields, writer }: DayProps) {
  return (
    <Card title="Verse of the day">
      <DayText
        field="verse"
        label="Verse of the day"
        placeholder="Paste today’s verse and its reference"
        fields={fields}
        writer={writer}
      />
    </Card>
  );
}

type AgendaGroup = 'overdue' | 'due' | 'planned';
const AGENDA_GROUPS: { key: AgendaGroup; title: string }[] = [
  { key: 'overdue', title: 'Overdue' },
  { key: 'due', title: 'Due' },
  { key: 'planned', title: 'Planned' },
];

/** Where an open task shows in the agenda of `dateKey`, or null. Overdue shows only on today's page. */
function agendaGroup(task: Task, dateKey: string, now: Date): AgendaGroup | null {
  if (task.status === 'done') return null;
  if (task.due && dateOf(task.due) === dateKey) return 'due';
  if (task.planned && dateOf(task.planned) === dateKey) return 'planned';
  if (dateKey === dayKey(now) && listGroup(task, now) === 'overdue') return 'overdue';
  return null;
}

/** The day's tasks (events come in stage 3): overdue (today only), due that day, planned that day. */
export function AgendaCard({ dateKey, onOpenTask }: { dateKey: string; onOpenTask: (id: string) => void }) {
  const t = useTheme();
  const now = useNow(60_000);
  const tasks = useTasks();
  const projects = useProjectNames();
  const newTask = useNewTask();
  const shown = tasks.map((task) => ({ task, group: agendaGroup(task, dateKey, now) })).filter((x) => x.group !== null);
  const count = shown.length;

  return (
    <Card
      title="Agenda"
      right={<Button label="+ Add task" accessibilityLabel="Add task" variant="secondary" onPress={() => newTask({ planned: dateKey }, onOpenTask)} />}>
      <Text style={[t.type.small, { color: t.mute, marginBottom: t.space.sm }]}>{`${count} open ${count === 1 ? 'task' : 'tasks'}`}</Text>
      {count === 0 && <Text style={[t.type.body, { color: t.mute }]}>Nothing planned</Text>}
      {AGENDA_GROUPS.map((g) => {
        const items = shown.filter((x) => x.group === g.key).map((x) => x.task);
        if (!items.length) return null;
        return (
          <View key={g.key} testID={`agenda-${g.key}`} style={{ gap: 2, marginBottom: t.space.sm }}>
            <Text style={[t.type.small, { color: g.key === 'overdue' ? t.danger : t.mute, fontWeight: '600' }]}>{g.title}</Text>
            {items.map((task) => (
              <TaskRow key={task.id} task={task} now={now} projectName={task.project ? projects.get(task.project) : undefined} onOpen={onOpenTask} />
            ))}
          </View>
        );
      })}
    </Card>
  );
}

export function WorkoutCard({ fields, writer, habit }: DayProps & { habit: Habit | undefined }) {
  const t = useTheme();
  return (
    <Card title="Work out" right={<HabitTick habit={habit} fields={fields} writer={writer} />}>
      <DayText field={howKey('workout')} label="How I completed it" placeholder="How I completed it" fields={fields} writer={writer} />
      <View style={[styles.metrics, { gap: t.space.sm, marginTop: t.space.md }]}>
        <DayNumber field="weight" label="Weight" unit="kg" fields={fields} writer={writer} />
        <DayNumber field="sleep" label="Sleep" unit="h" fields={fields} writer={writer} />
        <DayNumber field="steps" label="Steps" unit="steps" fields={fields} writer={writer} />
      </View>
    </Card>
  );
}

export function HabitCard({ fields, writer, habit }: DayProps & { habit: Habit }) {
  const label = habit.howLabel?.trim() || 'How I completed it';
  return (
    <Card title={habit.name} right={<HabitTick habit={habit} fields={fields} writer={writer} />}>
      <DayText field={howKey(habit.id)} label={label} placeholder={label} fields={fields} writer={writer} />
    </Card>
  );
}

export function VitaminsCard({ fields, writer, habit, vitamins }: DayProps & { habit: Habit | undefined; vitamins: string[] }) {
  const t = useTheme();
  const taken = vitamins.filter((v) => fields?.[vitaminKey(v)] === true).length;
  return (
    <Card
      title="Vitamins"
      right={
        <View style={[styles.metrics, { gap: t.space.sm, alignItems: 'center' }]}>
          <Text style={[t.type.small, { color: t.mute }]}>{`${taken} of ${vitamins.length}`}</Text>
          <HabitTick habit={habit} fields={fields} writer={writer} />
        </View>
      }>
      {vitamins.length === 0 ? (
        <Text style={[t.type.body, { color: t.mute }]}>Add vitamins in Settings.</Text>
      ) : (
        <View style={styles.vitamins}>
          {vitamins.map((v) => {
            const checked = fields?.[vitaminKey(v)] === true;
            return (
              <Pressable
                key={v}
                accessibilityRole="checkbox"
                accessibilityLabel={v}
                accessibilityState={{ checked }}
                onPress={() => writer.set(vitaminKey(v), !checked)}
                style={({ pressed }) => [styles.vitamin, { gap: t.space.sm }, pressed && { opacity: 0.6 }]}>
                <TickCircle color={habit?.color ?? t.fill} checked={checked} size={20} />
                <Text style={[t.type.body, { color: t.ink, flexShrink: 1 }]}>{v}</Text>
              </Pressable>
            );
          })}
        </View>
      )}
    </Card>
  );
}

export function JournalCard({ fields, writer, habit, questions }: DayProps & { habit: Habit | undefined; questions: JournalQuestion[] }) {
  const t = useTheme();
  const answered = questions.filter((q) => text(fields?.[journalKey(q.id)]).trim()).length;
  return (
    <Card
      title="Journal"
      right={
        <View style={[styles.metrics, { gap: t.space.sm, alignItems: 'center' }]}>
          <Text style={[t.type.small, { color: t.mute }]}>{`${answered} of ${questions.length} answered`}</Text>
          <HabitTick habit={habit} fields={fields} writer={writer} />
        </View>
      }>
      {questions.length === 0 ? (
        <Text style={[t.type.body, { color: t.mute }]}>Add journal questions in Settings.</Text>
      ) : (
        <View style={{ gap: t.space.md }}>
          {questions.map((q, i) => (
            <View key={q.id}>
              <Label>{`${i + 1}. ${q.text}`}</Label>
              <DayText field={journalKey(q.id)} label={q.text} fields={fields} writer={writer} />
            </View>
          ))}
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  label: { fontWeight: '600', marginBottom: 4 },
  ring: { alignItems: 'center', gap: 4 },
  metrics: { flexDirection: 'row' },
  metric: { flex: 1, minWidth: 0 },
  vitamins: { flexDirection: 'row', flexWrap: 'wrap' },
  vitamin: { flexDirection: 'row', alignItems: 'center', width: '50%', minHeight: 40 },
});
