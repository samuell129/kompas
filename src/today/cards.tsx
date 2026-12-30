// The Today screen's cards (spec 8.3), after obsidian_glass views/day.js. Ticks save at once
// (writer.set); typed text and numbers save once typing pauses (writer.type), and also when the
// screen closes or moves to another day.
import { router, type Href } from 'expo-router';
import { useSession } from '../fitness/SessionProvider';
import { useMemo, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../ui/Pressable';
import { activeHabits, habitKey, habitsOn, howKey, isDone, journalKey, vitaminKey, type DayFields } from '../days/dayFields';
import type { DayWriter } from '../days/useDay';
import { CALENDAR_AREAS, areaOfCalendar, type Habit, type JournalQuestion } from '../settings/sharedSettings';
import { Card } from '../ui/Card';
import { dayKey } from '../days/dates';
import { useNewTask } from '../tasks/NewTask';
import { TaskListRow } from '../tasks/TaskCard';
import { useProjectNames, useTasks } from '../tasks/TasksScreen';
import { dateOf, listGroup, timeOf, type Task } from '../tasks/task';
import { useRecordList, useRecords } from '../records/useRecords';
import { Dropdown } from '../ui/Dropdown';
import { estimateMinutes, toRoutine, type Routine } from '../fitness/routine';
import { planWorkout, workoutOn } from '../fitness/workoutTask';
import { Button, TextField } from '../ui/controls';
import { readTime } from '../ui/time';
import { TimeField } from '../ui/TimeField';
import { useNow } from '../ui/useNow';
import { HabitRing } from '../ui/HabitRing';
import { HABIT_CHECK, TickCircle } from '../ui/HabitRows';
import { LongList } from '../ui/LongList';
import { useTheme } from '../ui/appearance';
import { useTyped } from '../ui/useTyped';
import { SymbolView } from 'expo-symbols';
import { TimedRows } from '../calendar/DayPanel';
import { DayTimeline } from '../calendar/DayTimeline';
import { STRIP, tintFill } from '../calendar/tint';
import { useVerseOfTheDay } from '../calendar/useVerse';
import { monthsCovering, useMonthEvents } from '../calendar/EventsProvider';
import { dayItems, type DayItem } from '../calendar/layout';
import { useSharedSettings } from '../settings/useSharedSettings';
import { GlassCard } from '../ui/glass';
import { SECTION_HEADING } from '../ui/heading';
import { rowPress, shrink } from '../ui/press';
import { Chevron, NavRow, RowGroup } from '../ui/Rows';
import { TextButton } from '../ui/SectionTitle';

export interface DayProps {
  dateKey: string;
  fields: DayFields | null;
  writer: DayWriter;
}

const text = (v: unknown): string => (v === undefined || v === null ? '' : String(v));

function Label({ children }: { children: string }) {
  const t = useTheme();
  return <Text style={[t.type.small, styles.label, { color: t.mute }]}>{children}</Text>;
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
  const [value, setValue, guard, base] = useTyped(text(fields?.[field]));
  return (
    <TextField
      accessibilityLabel={label}
      placeholder={placeholder}
      multiline
      value={value}
      onFocus={guard.onFocus}
      onBlur={() => {
        guard.onBlur();
        onDone?.();
      }}
      autoFocus={autoFocus}
      onChangeText={(s) => {
        setValue(s);
        writer.type(field, s.trim() ? s : '', base);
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

/** What a habit's line says under its name: the vitamins taken, or the words written about it. */
function habitNote(h: Habit, fields: DayFields | null, vitamins: string[]): string {
  const said = text(fields?.[howKey(h.id)]).trim().split('\n')[0];
  if (h.id !== 'vitamins') return said;
  const taken = vitamins.filter((v) => fields?.[vitaminKey(v)] === true).length;
  return [vitamins.length ? `${taken} of ${vitamins.length}` : '', said].filter(Boolean).join(', ');
}

/** A habit as a line: a tick, its name, and a chevron that opens what goes with it. The journal has a block of its own. */
function HabitLine({ habit: h, first, vitamins, ...d }: DayProps & { habit: Habit; first: boolean; vitamins: string[] }) {
  const t = useTheme();
  const [open, setOpen] = useState(false);
  const checked = isDone(d.fields, h.id);
  const note = habitNote(h, d.fields, vitamins);
  const label = h.howLabel?.trim() || 'How I completed it';
  return (
    <View style={[!first && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.line }, open && { zIndex: 10 }]}>
      <View style={styles.habit}>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityLabel={h.name}
          accessibilityState={{ checked }}
          onPress={() => d.writer.set(habitKey(h.id), !checked)}
          style={({ pressed }) => [styles.habitMain, rowPress(pressed)]}
        >
          <TickCircle color={h.color} checked={checked} check={HABIT_CHECK} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[t.type.body, { color: t.ink }]} numberOfLines={2}>
              {h.name}
            </Text>
            {note && !open ? (
              <Text style={[t.type.small, { color: t.mute }]} numberOfLines={1}>
                {note}
              </Text>
            ) : null}
          </View>
        </Pressable>
        {h.id !== 'journal' && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Details of ${h.name}`}
            accessibilityState={{ expanded: open }}
            onPress={() => setOpen(!open)}
            style={({ pressed }) => [styles.habitMore, shrink(pressed)]}
          >
            <SymbolView
              name={{ ios: open ? 'chevron.up' : 'chevron.down', android: 'expand_more', web: open ? 'expand_less' : 'expand_more' } as never}
              tintColor={t.mute}
              size={20}
            />
          </Pressable>
        )}
      </View>
      {open && (
        <View style={styles.habitDetails}>
          {h.id === 'workout' && <RoutinePicker {...d} />}
          {h.id === 'vitamins' && <Vitamins {...d} vitamins={vitamins} color={h.color} />}
          <View>
            <Label>{label}</Label>
            <DayText field={howKey(h.id)} label={label} placeholder={h.name} fields={d.fields} writer={d.writer} />
          </View>
        </View>
      )}
    </View>
  );
}

/** The day's habits. `column`: the PC's left column with the large ring; else a card with the ring beside the count. */
export function HabitsCard({ habits, vitamins, column, ...d }: DayProps & { habits: Habit[]; vitamins: string[]; column?: boolean }) {
  const t = useTheme();
  const active = habitsOn(habits, d.dateKey, d.fields);
  const done = active.filter((h) => isDone(d.fields, h.id)).length;
  const left = active.length - done;
  const ring = (size: number, stroke: number) => (
    <HabitRing habits={habits} day={d.dateKey} fields={d.fields} size={size} stroke={stroke} label={`${done}/${active.length}`} />
  );
  const lines = activeHabits(habits).map((h, i) => <HabitLine key={h.id} {...d} habit={h} first={i === 0} vitamins={vitamins} />);
  if (column)
    return (
      <Card title="Habits">
        <View style={styles.ring}>{ring(128, 12)}</View>
        {lines}
      </Card>
    );
  return (
    <GlassCard style={{ gap: 6 }}>
      <View style={styles.ringRow}>
        {ring(72, 8)}
        <View style={{ flex: 1 }}>
          <Text {...SECTION_HEADING} style={[t.type.section, { color: t.ink }]}>
            Habits
          </Text>
          <Text style={[t.type.small, { color: t.mute }]}>{left ? `${left} left${d.dateKey === dayKey(new Date()) ? ' today' : ''}` : 'All done'}</Text>
        </View>
      </View>
      <View>{lines}</View>
    </GlassCard>
  );
}

export function VerseCard({ dateKey, fields, writer }: DayProps) {
  useVerseOfTheDay(dateKey, dateKey === dayKey(useNow(60_000)));
  return (
    <Card
      title="Verse of the day"
      right={
        <TextButton label="bible.com" onPress={() => void Linking.openURL('https://www.bible.com/verse-of-the-day')} />
      }
    >
      <VerseBody fields={fields} writer={writer} />
    </Card>
  );
}

type AgendaGroup = 'overdue' | 'due' | 'planned';
const AGENDA_GROUPS: AgendaGroup[] = ['overdue', 'due', 'planned'];

/** Where an open task shows in the agenda of `dateKey`, or null. Overdue shows only on today's page. */
function agendaGroup(task: Task, dateKey: string, now: Date): AgendaGroup | null {
  if (task.status === 'done' || task.eventId) return null; // a task made into an event shows as the event
  if (task.due && dateOf(task.due) === dateKey) return 'due';
  // Before "Planned": an overdue task planned for today must not hide at the bottom.
  if (dateKey === dayKey(now) && listGroup(task, now) === 'overdue') return 'overdue';
  if (task.planned && dateOf(task.planned) === dateKey) return 'planned';
  return null;
}

/** An all-day event as a tinted strip. */
function AllDayEvent({ item, onOpen }: { item: DayItem; onOpen: (item: DayItem) => void }) {
  const t = useTheme();
  const c = item.color ?? t.fill;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => onOpen(item)}
      style={[styles.allDay, { backgroundColor: tintFill(c, t.dark), borderLeftColor: c }]}
    >
      <Text numberOfLines={1} style={{ color: t.ink, fontWeight: '700', flex: 1 }}>
        {item.title}
      </Text>
      <Text style={[t.type.small, { color: t.mute }]}>All day</Text>
    </Pressable>
  );
}

/**
 * The day's agenda: the open tasks (late ones only on today's page, then due that day, then planned that day), and
 * under them the events: all-day ones first, then the timed events and tasks with "now" on today. `hours` draws
 * the timed ones on an hour grid (the PC), else they are lines.
 */
export function AgendaCard({
  dateKey,
  onOpenTask,
  onOpenEvent = () => undefined,
  onNewEvent = () => undefined,
  hours,
}: {
  dateKey: string;
  onOpenTask: (id: string) => void;
  onOpenEvent?: (calendarId: string, id: string) => void;
  onNewEvent?: () => void;
  hours?: boolean;
}) {
  const t = useTheme();
  const now = useNow(60_000);
  const tasks = useTasks();
  const projects = useProjectNames();
  const newTask = useNewTask();
  const settings = useSharedSettings();
  const { events } = useMonthEvents(monthsCovering(dateKey, dateKey));
  const areaOf = (id: string) => areaOfCalendar(settings, id);
  const items = dayItems(dateKey, events, tasks, { tasks: true, events: true, areaOf });
  const allDay = items.filter((i) => i.kind === 'event' && i.time === null);
  const timed = items.filter((i) => i.time !== null);
  const openItem = (i: DayItem) => (i.kind === 'event' ? onOpenEvent(i.calendarId ?? '', i.id) : onOpenTask(i.id));
  const shown = tasks.map((task) => ({ task, group: agendaGroup(task, dateKey, now) })).filter((x) => x.group !== null);
  const isToday = dateKey === dayKey(now);
  const nowAt = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const areaName = (cal: string) => CALENDAR_AREAS.find((a) => a.id === areaOf(cal))?.name;
  const heading: Record<AgendaGroup, string> = { overdue: 'late', due: isToday ? 'due today' : 'due', planned: 'planned' };

  return (
    <>
      <Card
        title="Tasks"
        bodyStyle={styles.lines}
        right={<TextButton label="New task" onPress={() => newTask({ planned: dateKey }, onOpenTask)} />}
      >
        {shown.length === 0 && <Text style={[t.type.body, styles.none, { color: t.mute }]}>No tasks</Text>}
        {AGENDA_GROUPS.map((key) => {
          const list = shown.filter((x) => x.group === key).map((x) => x.task);
          if (!list.length) return null;
          return (
            <View key={key} testID={`agenda-${key}`}>
              <Text style={[styles.groupHead, { color: key === 'overdue' ? t.danger : t.mute }]}>{`${list.length} ${heading[key]}`}</Text>
              <LongList
                what={heading[key]}
                items={list}
                row={(task, i) => (
                  <TaskListRow
                    key={task.id}
                    task={task}
                    now={now}
                    projectName={task.project ? projects.get(task.project) : undefined}
                    wide={false}
                    noArea
                    noLine={i === 0}
                    onOpen={onOpenTask}
                  />
                )}
              />
            </View>
          );
        })}
      </Card>
      <Card title="Events" right={<TextButton label="New event" onPress={onNewEvent} />}>
        <View style={{ gap: t.space.sm }}>
          {allDay.length > 0 && (
            <View testID="agenda-all-day" style={{ gap: 4 }}>
              {allDay.map((i) => (
                <AllDayEvent key={`${i.calendarId}/${i.id}`} item={i} onOpen={openItem} />
              ))}
            </View>
          )}
          {items.length === 0 && !hours && <Text style={[t.type.body, { color: t.mute }]}>No events</Text>}
          {hours ? (
            <DayTimeline testID="agenda-timeline" day={dateKey} items={timed} now={now} onOpen={openItem} hourHeight={28} />
          ) : (
            (timed.length > 0 || isToday) && (
              <TimedRows
                testID="agenda-timeline"
                items={timed}
                now={now}
                onOpen={openItem}
                areaName={areaName}
                nowAt={isToday ? nowAt : undefined}
              />
            )
          )}
        </View>
      </Card>
    </>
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
    <View style={[styles.metrics, { gap: t.space.sm, flexWrap: 'wrap', alignItems: 'flex-end', zIndex: 10 }]}>
      <View style={{ gap: 4 }}>
        <Label>Routine</Label>
        {routines.length === 0 ? (
          <Text style={{ color: t.mute }}>No routines yet</Text>
        ) : (
          <Dropdown
            label={chosen?.name ?? 'Choose routine'}
            active={!!chosen}
            search="Search routines"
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
          <TimeField
            label="Workout time"
            value={time}
            onFocus={() => setTyping(planned)}
            onChange={setTyping}
            onCommit={(text) => {
              setTyping(null);
              const at = readTime(text);
              if (at !== null && at !== planned) void plan(chosen, at);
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

function Vitamins({ fields, writer, vitamins, color }: DayProps & { vitamins: string[]; color: string }) {
  const t = useTheme();
  if (vitamins.length === 0) return <Text style={[t.type.body, { color: t.mute }]}>Add vitamins in Settings.</Text>;
  return (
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
            style={({ pressed }) => [styles.vitamin, { gap: t.space.sm }, shrink(pressed)]}
          >
            <TickCircle color={color} checked={checked} size={20} />
            <Text style={[t.type.body, { color: t.ink, flexShrink: 1 }]}>{v}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A question as a line with the answer under it; a tap opens the box to write in. */
function Question({ q, ...d }: DayProps & { q: JournalQuestion }) {
  const t = useTheme();
  const [open, setOpen] = useState(false);
  const answer = text(d.fields?.[journalKey(q.id)]).trim();
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={q.text}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={({ pressed }) => [styles.question, rowPress(pressed)]}
      >
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[t.type.body, { color: t.ink }]}>{q.text}</Text>
          {answer && !open ? (
            <Text style={[t.type.small, { color: t.mute }]} numberOfLines={3}>
              {answer}
            </Text>
          ) : null}
        </View>
        {open ? null : <Chevron />}
      </Pressable>
      {open && (
        <View style={{ paddingBottom: 12 }}>
          <DayText field={journalKey(q.id)} label={`Answer: ${q.text}`} fields={d.fields} writer={d.writer} rows={3} autoFocus />
        </View>
      )}
    </View>
  );
}

/** Questions listed before "N more questions"; an answered one is always there. */
const QUESTIONS_SHOWN = 2;

export function JournalCard({ questions, ...d }: DayProps & { questions: JournalQuestion[] }) {
  const t = useTheme();
  const [all, setAll] = useState(false);
  // Chosen when the day opens: a question must not leave its place while it is being answered.
  const [answered] = useState(() => new Set(questions.filter((q) => text(d.fields?.[journalKey(q.id)]).trim()).map((q) => q.id)));
  const shown = all ? questions : questions.filter((q, i) => i < QUESTIONS_SHOWN || answered.has(q.id));
  const more = questions.length - shown.length;
  return (
    <RowGroup title="Journal">
      {questions.length === 0 && <Text style={[t.type.body, styles.none, { color: t.mute }]}>Add journal questions in Settings.</Text>}
      {shown.map((q) => (
        <Question key={q.id} {...d} q={q} />
      ))}
      {more > 0 && <NavRow title={`${more} more ${more === 1 ? 'question' : 'questions'}`} onPress={() => setAll(true)} />}
    </RowGroup>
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
  lines: { paddingVertical: 4 },
  none: { paddingVertical: 10 },
  groupHead: { fontSize: 14, fontWeight: '600', paddingTop: 8 },
  habit: { flexDirection: 'row', alignItems: 'center' },
  habitMain: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 46, paddingVertical: 4 },
  habitMore: { width: 44, height: 44, marginRight: -12, alignItems: 'center', justifyContent: 'center' },
  habitDetails: { gap: 12, paddingBottom: 14 },
  question: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 46, paddingVertical: 8 },
  label: { fontWeight: '600', marginBottom: 4 },
  ring: { alignItems: 'center', paddingVertical: 10 },
  ringRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  metrics: { flexDirection: 'row' },
  metric: { flex: 1, minWidth: 0 },
  vitamins: { flexDirection: 'row', flexWrap: 'wrap' },
  vitamin: { flexDirection: 'row', alignItems: 'center', width: '50%', minHeight: 40 },
});
