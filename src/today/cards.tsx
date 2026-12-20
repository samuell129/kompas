// The Today screen's cards (spec 8.3), after obsidian_glass views/day.js. Ticks save at once
// (writer.set); typed text and numbers save once typing pauses (writer.type), and also when the
// screen closes or moves to another day.
import { router, type Href } from 'expo-router';
import { useSession } from '../fitness/SessionProvider';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { habitKey, howKey, isDone, journalKey, vitaminKey, type DayFields } from '../days/dayFields';
import type { DayWriter } from '../days/useDay';
import { CALENDAR_AREAS, areaOfCalendar, type Habit, type JournalQuestion } from '../settings/sharedSettings';
import { Card } from '../ui/Card';
import { dayKey } from '../days/dates';
import { useNewTask } from '../tasks/NewTask';
import { TaskRow } from '../tasks/TaskRow';
import { useProjectNames, useTasks } from '../tasks/TasksScreen';
import { dateOf, listGroup, timeOf, type Task } from '../tasks/task';
import { useRecordList, useRecords } from '../records/useRecords';
import { Dropdown } from '../ui/Dropdown';
import { estimateMinutes, toRoutine, type Routine } from '../fitness/routine';
import { planWorkout, workoutOn } from '../fitness/workoutTask';
import { Button, TextField } from '../ui/controls';
import { useNow } from '../ui/useNow';
import { HabitRing } from '../ui/HabitRing';
import { HABIT_CHECK, HabitRows, TickCircle } from '../ui/HabitRows';
import { useTheme } from '../ui/appearance';
import { SmallButton, TimedRows } from '../calendar/DayPanel';
import { STRIP, tintFill } from '../calendar/tint';
import { useVerseOfTheDay } from '../calendar/useVerse';
import { monthsCovering, useEventsActions, useMonthEvents } from '../calendar/EventsProvider';
import { dayItems, type DayItem } from '../calendar/layout';
import { useSharedSettings } from '../settings/useSharedSettings';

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
      style={({ pressed }) => pressed && { opacity: 0.6 }}
    >
      <TickCircle color={habit.color} checked={checked} size={26} check={HABIT_CHECK} />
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
  autoFocus,
  onDone,
}: { field: string; label: string; placeholder?: string; rows?: number; autoFocus?: boolean; onDone?: () => void } & Omit<
  DayProps,
  'dateKey'
>) {
  const v = useTypedValue(text(fields?.[field]));
  return (
    <TextField
      accessibilityLabel={label}
      placeholder={placeholder}
      multiline
      value={v.value}
      onFocus={v.onFocus}
      onBlur={() => {
        v.onBlur();
        onDone?.();
      }}
      autoFocus={autoFocus}
      onChangeText={(s) => {
        v.setValue(s);
        writer.type(field, s.trim() ? s : '');
      }}
      style={{ minHeight: rows * 22 + 16, textAlignVertical: 'top', flexGrow: 1 }}
    />
  );
}

/** A saved verse reads in full as text (a field cut it off, owner 20 Dec); a tap opens it for editing. */
function VerseBody({ fields, writer }: Omit<DayProps, 'dateKey'>) {
  const t = useTheme();
  const [editing, setEditing] = useState(false);
  const saved = text(fields?.verse);
  if (!saved || editing)
    return (
      <View>
        <DayText
          field="verse"
          label="Verse of the day"
          placeholder="Paste today’s verse and its reference"
          fields={fields}
          writer={writer}
          autoFocus={editing}
          onDone={() => setEditing(false)}
        />
      </View>
    );
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Edit the verse" onPress={() => setEditing(true)}>
      <Text style={[t.type.body, { color: t.ink }]}>{saved}</Text>
    </Pressable>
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

export function HabitsCard({ dateKey, fields, habits, isToday, fill }: DayProps & { habits: Habit[]; isToday: boolean; fill?: boolean }) {
  const t = useTheme();
  const active = habits.filter((h) => !h.retired);
  const done = active.filter((h) => isDone(fields, h.id)).length;
  return (
    <Card
      style={fill ? { flex: 1 } : undefined}
      title={isToday ? 'Today' : 'Habits'}
      right={<Text style={[t.type.small, { color: t.mute }]}>{`${done} of ${active.length}`}</Text>}
    >
      <View style={[styles.ring, { marginBottom: t.space.md }]}>
        <HabitRing habits={habits} fields={fields} size={118} stroke={12} label={`${done}/${active.length}`} />
        <Text style={[t.type.small, { color: t.mute }]}>habits done</Text>
      </View>
      <HabitRows dateKey={dateKey} icons={false} divided />
    </Card>
  );
}

export function VerseCard({ dateKey, fields, writer }: DayProps) {
  const t = useTheme();
  useVerseOfTheDay(dateKey, dateKey === dayKey(useNow(60_000)));
  return (
    <Card
      title="Verse of the day"
      right={
        <Pressable accessibilityRole="link" hitSlop={8} onPress={() => Linking.openURL('https://www.bible.com/verse-of-the-day')}>
          <Text style={{ color: t.link, fontSize: 15, fontWeight: '500' }}>bible.com</Text>
        </Pressable>
      }
    >
      <VerseBody fields={fields} writer={writer} />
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
  if (task.status === 'done' || task.eventId) return null; // a task made into an event shows as the event
  if (task.due && dateOf(task.due) === dateKey) return 'due';
  if (task.planned && dateOf(task.planned) === dateKey) return 'planned';
  if (dateKey === dayKey(now) && listGroup(task, now) === 'overdue') return 'overdue';
  return null;
}

const plural = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

/**
 * The day's agenda: all-day events first, then a timeline of timed events and tasks (with "now" on
 * today), then the open tasks: overdue (today only), due that day, planned that day.
 */
export function AgendaCard({
  dateKey,
  onOpenTask,
  onOpenEvent = () => undefined,
  title = 'Agenda',
}: {
  dateKey: string;
  onOpenTask: (id: string) => void;
  onOpenEvent?: (calendarId: string, id: string) => void;
  title?: string;
}) {
  const t = useTheme();
  const now = useNow(60_000);
  const tasks = useTasks();
  const projects = useProjectNames();
  const newTask = useNewTask();
  const settings = useSharedSettings();
  const { client } = useEventsActions();
  const { events } = useMonthEvents(monthsCovering(dateKey, dateKey));
  const [wide, setWide] = useState(false);
  const areaOf = (id: string) => areaOfCalendar(settings, id);
  const items = dayItems(dateKey, events, tasks, { tasks: true, events: true, areaOf });
  const allDay = items.filter((i) => i.kind === 'event' && i.time === null);
  const timed = items.filter((i) => i.time !== null);
  const eventCount = items.filter((i) => i.kind === 'event').length;
  const openItem = (i: DayItem) => (i.kind === 'event' ? onOpenEvent(i.calendarId ?? '', i.id) : onOpenTask(i.id));
  const shown = tasks.map((task) => ({ task, group: agendaGroup(task, dateKey, now) })).filter((x) => x.group !== null);
  const count = shown.length;
  const isToday = dateKey === dayKey(now);
  const nowAt = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const areaName = (cal: string) => CALENDAR_AREAS.find((a) => a.id === areaOf(cal))?.name;

  const schedule = (
    <View style={{ gap: t.space.sm, flex: wide ? 1 : undefined }}>
      {count === 0 && eventCount === 0 && <Text style={[t.type.body, { color: t.mute }]}>Nothing planned</Text>}
      {allDay.length > 0 && (
        <View testID="agenda-all-day" style={{ gap: 4 }}>
          {allDay.map((i) => {
            const c = i.color ?? t.fill;
            return (
              <Pressable
                key={`${i.calendarId}/${i.id}`}
                accessibilityRole="button"
                onPress={() => openItem(i)}
                style={[styles.allDay, { backgroundColor: tintFill(c, t.dark), borderLeftColor: c }]}
              >
                <Text numberOfLines={1} style={{ color: t.ink, fontWeight: '700', flex: 1 }}>
                  {i.title}
                </Text>
                <Text style={[t.type.small, { color: t.mute }]}>All day</Text>
              </Pressable>
            );
          })}
        </View>
      )}
      {(timed.length > 0 || isToday) && (
        <TimedRows
          testID="agenda-timeline"
          items={timed}
          now={now}
          onOpen={openItem}
          areaName={areaName}
          nowAt={isToday ? nowAt : undefined}
        />
      )}
    </View>
  );

  const todo = AGENDA_GROUPS.map((g) => {
    const list = shown.filter((x) => x.group === g.key).map((x) => x.task);
    if (!list.length) return null;
    const late = g.key === 'overdue';
    return (
      <View key={g.key} testID={`agenda-${g.key}`} style={{ gap: 2, marginBottom: t.space.sm }}>
        <View style={styles.groupHead}>
          {late && <View style={[styles.lateDot, { backgroundColor: t.danger }]} />}
          <Text style={{ color: t.ink, fontWeight: '700', fontSize: 14 }}>{g.title}</Text>
          <Text style={{ color: t.mute, fontSize: 13 }}>{list.length}</Text>
        </View>
        {list.map((task) => (
          <TaskRow
            key={task.id}
            task={task}
            now={now}
            projectName={task.project ? projects.get(task.project) : undefined}
            onOpen={onOpenTask}
          />
        ))}
      </View>
    );
  });
  const hasTodo = todo.some(Boolean);

  return (
    <Card
      title={title}
      right={<SmallButton label="+ Add task" accessibilityLabel="New task" onPress={() => newTask({ planned: dateKey }, onOpenTask)} />}
    >
      <View onLayout={(e) => setWide(e.nativeEvent.layout.width >= 620)}>
        <Text style={[t.type.small, { color: t.mute, marginBottom: t.space.md }]}>
          {client ? `${plural(eventCount, 'event')}, ${plural(count, 'open task')}` : plural(count, 'open task')}
        </Text>
        {wide && hasTodo ? (
          <View style={styles.agendaCols}>
            {schedule}
            <View style={[styles.agendaTodo, { borderLeftColor: t.line }]}>{todo}</View>
          </View>
        ) : (
          <View style={{ gap: t.space.md }}>
            {schedule}
            {hasTodo && <View>{todo}</View>}
          </View>
        )}
      </View>
    </Card>
  );
}

/** The day's routine (spec 8.3 item 4): picking one plans that day's workout task, at the time if one is typed. */
function RoutinePicker({ dateKey, fields, writer }: DayProps) {
  const t = useTheme();
  const records = useRecords();
  const tasks = useTasks();
  const entries = useRecordList('routines');
  const routines = useMemo(() => entries.map(toRoutine).sort((a, b) => a.name.localeCompare(b.name, 'cs')), [entries]);
  const task = workoutOn(tasks, dateKey);
  const chosenId = task?.routine ?? text(fields?.routine);
  const chosen = routines.find((r) => r.id === chosenId);
  const session = useSession();
  // The time shown is the task's (it follows the day on screen); only while typing does the field keep its own text.
  const planned = task?.planned ? (timeOf(task.planned) ?? '') : '';
  const [typing, setTyping] = useState<string | null>(null);
  const time = typing ?? planned;
  const plan = async (r: Routine, at: string) => {
    await planWorkout(records, tasks, dateKey, r, /^\d{1,2}:\d{2}$/.test(at) ? at.padStart(5, '0') : undefined);
    await writer.set('routine', r.id);
  };
  return (
    <View style={[styles.metrics, { gap: t.space.sm, marginBottom: t.space.md, alignItems: 'flex-end', zIndex: 10 }]}>
      <View style={{ gap: 4 }}>
        <Label>Routine</Label>
        {routines.length === 0 ? (
          <Text style={{ color: t.mute }}>No routines yet</Text>
        ) : (
          <Dropdown
            label={chosen?.name ?? 'Choose routine'}
            active={!!chosen}
            value={chosen?.id ?? ''}
            items={routines.map((r) => ({ value: r.id, label: `${r.name}, ${estimateMinutes(r.exercises)} min` }))}
            onChange={(id) => {
              const r = routines.find((x) => x.id === id);
              if (r) void plan(r, time);
            }}
          />
        )}
      </View>
      {chosen ? (
        <View style={[styles.metric, { maxWidth: 110 }]}>
          <Label>Time</Label>
          <TextField
            accessibilityLabel="Workout time"
            placeholder="HH:mm"
            value={time}
            onFocus={() => setTyping(planned)}
            onChangeText={setTyping}
            onBlur={() => {
              setTyping(null);
              if (time !== planned && (time === '' || /^\d{1,2}:\d{2}$/.test(time))) void plan(chosen, time);
            }}
          />
        </View>
      ) : null}
      {chosen && session && task?.status !== 'done' && (session.session || chosen.exercises.some((x) => x.name.trim())) ? (
        // A workout already running (any routine) is opened, never replaced unsaved.
        <Button
          label={session.session ? 'Open timer' : 'Start now'}
          accessibilityLabel={session.session ? 'Open workout timer' : 'Start workout now'}
          onPress={() => {
            if (!session.session) session.start(chosen, dateKey, task?.routine === chosen.id ? task.id : undefined);
            router.push('/workout' as Href);
          }}
        />
      ) : null}
    </View>
  );
}

export function WorkoutCard({ dateKey, fields, writer, habit, fill }: DayProps & { habit: Habit | undefined; fill?: boolean }) {
  const t = useTheme();
  return (
    <Card title="Work out" style={fill ? { flex: 1 } : undefined} right={<HabitTick habit={habit} fields={fields} writer={writer} />}>
      <RoutinePicker dateKey={dateKey} fields={fields} writer={writer} />
      <Label>How I completed it</Label>
      <DayText field={howKey('workout')} label="How I completed it" placeholder="Notes" fields={fields} writer={writer} rows={3} />
      <View style={[styles.metrics, { gap: t.space.sm, marginTop: t.space.md }]}>
        <DayNumber field="weight" label="Weight" unit="kg" fields={fields} writer={writer} />
        <DayNumber field="sleep" label="Sleep" unit="h" fields={fields} writer={writer} />
        <DayNumber field="steps" label="Steps" unit="steps" fields={fields} writer={writer} />
      </View>
    </Card>
  );
}

export function HabitCard({ fields, writer, habit, fill }: DayProps & { habit: Habit; fill?: boolean }) {
  const label = habit.howLabel?.trim() || 'How I completed it';
  return (
    <Card title={habit.name} style={fill ? { flex: 1 } : undefined} right={<HabitTick habit={habit} fields={fields} writer={writer} />}>
      <Label>{label}</Label>
      <View style={{ flexGrow: 1 }}>
        <DayText field={howKey(habit.id)} label={label} placeholder={habit.name} fields={fields} writer={writer} rows={fill ? 5 : 2} />
      </View>
    </Card>
  );
}

export function VitaminsCard({
  fields,
  writer,
  habit,
  vitamins,
  fill,
}: DayProps & { habit: Habit | undefined; vitamins: string[]; fill?: boolean }) {
  const t = useTheme();
  const taken = vitamins.filter((v) => fields?.[vitaminKey(v)] === true).length;
  return (
    <Card
      title="Vitamins"
      style={fill ? { flex: 1 } : undefined}
      right={
        <View style={[styles.metrics, { gap: t.space.sm, alignItems: 'center' }]}>
          <Text style={[t.type.small, { color: t.mute }]}>{`${taken} of ${vitamins.length}`}</Text>
          <HabitTick habit={habit} fields={fields} writer={writer} />
        </View>
      }
    >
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
                style={({ pressed }) => [styles.vitamin, { gap: t.space.sm }, pressed && { opacity: 0.6 }]}
              >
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

export function JournalCard({
  fields,
  writer,
  habit,
  questions,
  columns = 1,
}: DayProps & { habit: Habit | undefined; questions: JournalQuestion[]; columns?: number }) {
  const t = useTheme();
  const answered = questions.filter((q) => text(fields?.[journalKey(q.id)]).trim()).length;
  return (
    <Card
      title="Journal"
      right={
        <View style={[styles.metrics, { gap: t.space.sm, alignItems: 'center' }]}>
          <Text style={[t.type.small, { color: t.mute }]}>{`${answered} of ${questions.length}`}</Text>
          <HabitTick habit={habit} fields={fields} writer={writer} />
        </View>
      }
    >
      {questions.length === 0 ? (
        <Text style={[t.type.body, { color: t.mute }]}>Add journal questions in Settings.</Text>
      ) : (
        <View style={[styles.questions, { rowGap: t.space.md }]}>
          {questions.map((q, i) => (
            <View key={q.id} style={{ width: `${100 / columns}%`, paddingHorizontal: columns > 1 ? 8 : 0 }}>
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
  allDay: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 32,
    borderRadius: 8,
    borderLeftWidth: STRIP,
    paddingHorizontal: 10,
  },
  agendaCols: { flexDirection: 'row', gap: 20, alignItems: 'flex-start' },
  agendaTodo: { flex: 1, borderLeftWidth: StyleSheet.hairlineWidth, paddingLeft: 20 },
  groupHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  lateDot: { width: 9, height: 9, borderRadius: 5 },
  questions: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -8 },
  label: { fontWeight: '600', marginBottom: 4 },
  ring: { alignItems: 'center', gap: 4 },
  metrics: { flexDirection: 'row' },
  metric: { flex: 1, minWidth: 0 },
  vitamins: { flexDirection: 'row', flexWrap: 'wrap' },
  vitamin: { flexDirection: 'row', alignItems: 'center', width: '50%', minHeight: 40 },
});
