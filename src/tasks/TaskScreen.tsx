// One task (spec 8.5 "Task screen"): status and priority, area, project, linked record, a big tick;
// the description; Planned and Due with a duration and its end time; the checklist; what it
// depends on (loops refused) and what it blocks; Delete with Undo. Everything saves as you go.
import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../ui/Pressable';
import type { IndexEntry } from '../data/fileIndex';
import { dayKey, parseKey } from '../days/dates';
import { useFocus } from '../focus/FocusProvider';
import { newUlid } from '../model/note';
import { RemovedRow, usePendingRemove } from '../ui/PendingRemove';
import { addItem as addListItem, CHECK_KEYS, removeItem, itemKey, tickItem } from './lists';
import { RecordPicker, recordTitle } from '../records/RecordPicker';
import { useRecordWriter } from '../records/useRecordWriter';
import { useRecordById, useRecordList, useRecords } from '../records/useRecords';
import { AREAS } from '../settings/sharedSettings';
import { Card } from '../ui/Card';
import { FieldGroup, FieldRow } from '../ui/FieldRow';
import { GlassCard } from '../ui/glass';
import { usePageActions } from '../ui/pageActions';
import { SectionTitle, TextButton } from '../ui/SectionTitle';
import { usePane } from '../ui/useWindowSize';
import { Button, Chip, Segmented, TextField } from '../ui/controls';
import { DateTimeField } from '../ui/DateTimeField';
import { TickCircle } from '../ui/HabitRows';
import { UndoToast } from '../ui/UndoToast';
import { useNow } from '../ui/useNow';
import { usePageHide } from '../ui/usePageHide';
import { MissingRecord } from '../ui/MissingRecord';
import { useGrowingField } from '../ui/useGrowingField';
import { useTyped } from '../ui/useTyped';
import { useTheme } from '../ui/useTheme';
import { useEventsActions } from '../calendar/EventsProvider';
import { firstDate, parseRepeat } from '../days/repeat';
import { MakeEvent } from './MakeEvent';
import { ProjectPill } from './TaskCard';
import { whenLabel } from './TaskRow';
import { followDate, RepeatField } from './RepeatField';
import { nextLabel, setStatus, skipOnce } from './tickTask';
import { nextDate } from './repeating';
import { withoutOwn } from '../reminders/own';
import { ReminderStrip, RemindRow } from '../reminders/RemindField';
import { FilesSection } from '../files/FilesSection';
import { forgetFiles } from '../files/owedFolders';
import { useNotesStore } from '../notes/NotesContext';
import { useFilesClient } from '../files/useFilesClient';
import type { RecordFields } from '../records/records';
import {
  blocks,
  dependsOnOf,
  DURATIONS,
  dateOf,
  durationLabel,
  endTime,
  isOverdue,
  repeatText,
  toTask,
  warnings,
  wouldLoop,
  type Task,
} from './task';
import { PAGE_MAX } from '@/src/ui/pageWidth';
import { LinksIn } from '../ui/LinksIn';
import { PageScroll } from '../ui/PageScroll';
import { saveOrTell } from '../ui/notice';
import { usePaper } from '../ui/paper';

const STATUSES = [
  { value: 'open', label: 'To do' },
  { value: 'active', label: 'In progress' },
  { value: 'waiting', label: 'Waiting' },
  { value: 'done', label: 'Done' },
] as const;

const PRIORITIES = [
  { value: 'high', label: 'High' },
  { value: 'normal', label: 'Normal' },
  { value: 'low', label: 'Low' },
] as const;

const AREA_OPTIONS = AREAS.map((a) => ({ value: a.id as string, label: a.name }));

type Nav = {
  onBack: () => void;
  onOpenTask: (id: string) => void;
  /** Opens any record (a note, an idea, a task, a project). */
  onOpenRecord: (e: IndexEntry) => void;
  /** Opens a Google event (after Make event). */
  onOpenEvent?: (calendarId: string, eventId: string) => void;
};

/** `fill` stretches the card to its row's height (review grids). */
export function Section({
  title,
  children,
  right,
  fill,
}: {
  title: string;
  children: React.ReactNode;
  right?: React.ReactNode;
  fill?: boolean;
}) {
  return (
    <Card title={title} right={right} style={fill ? { flex: 1 } : undefined}>
      <View style={{ gap: 8 }}>{children}</View>
    </Card>
  );
}

/** `reminder`: the time (HH:mm) of the reminder this task was opened from. */
export function TaskScreen({ id, reminder, ...nav }: { id: string; reminder?: string } & Nav) {
  const entry = useRecordById(id);
  if (!entry || entry.folder !== 'tasks') {
    return <MissingRecord what="task" onBack={nav.onBack} />;
  }
  const from = reminder && /^\d{2}:\d{2}$/.test(reminder) ? reminder : undefined;
  return <TaskForm key={id} task={toTask(entry)} fields={entry.fields} from={from} {...nav} />;
}

function TaskForm({
  task,
  fields,
  from,
  onBack,
  onOpenTask,
  onOpenRecord,
  onOpenEvent,
}: { task: Task; fields: RecordFields; from?: string } & Nav) {
  const t = useTheme();
  const now = useNow(60_000);
  const today = dayKey(now);
  const records = useRecords();
  const writer = useRecordWriter(task.id);
  const focus = useFocus();
  const allEntries = useRecordList('tasks');
  const all = useMemo(() => allEntries.map(toTask), [allEntries]);
  const byId = useMemo(() => new Map(all.map((x) => [x.id, x])), [all]);
  const linked = useRecordById(task.linked);
  const helper = useEventsActions().client !== null;
  const files = useFilesClient();
  const store = useNotesStore();
  const removeTask = () => records.remove(task.id).then((gone) => forgetFiles(store, 'tasks', task.id, gone));

  const [title, setTitle, titleGuard, titleBase] = useTyped(task.title);
  const grow = useGrowingField(title);
  const [naming, setNaming] = useState(false);
  const [description, setDescription, descriptionGuard, descriptionBase] = useTyped(task.body);
  const growText = useGrowingField(description);
  const [newItem, setNewItem] = useState('');
  const [loopError, setLoopError] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [asking, setAsking] = useState(false);

  // Leaving the screen while the Undo toast is up deletes the task then, as the Inbox does.
  const deletingRef = useRef(false);
  useEffect(() => {
    deletingRef.current = deleting;
  }, [deleting]);
  useEffect(
    () => () => {
      if (deletingRef.current) void saveOrTell('Task not deleted', removeTask);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once, when the screen closes
    [records, task.id],
  );

  const done = task.status === 'done';
  const date = task.due ?? task.planned;
  const changeStatus = (s: Task['status']) => void writer.flush().then(() => setStatus(records, task, s, now));
  /** A changed date takes along a weekly or monthly rule that was made from it. */
  const changeDates = (dates: { planned?: string; due?: string }) => {
    const after = 'due' in dates ? (dates.due ?? task.planned) : (task.due ?? dates.planned);
    void writer.change((f) => ({ ...withoutOwn(f), ...dates, repeat: task.repeat ? followDate(task.repeat, date, after) : f.repeat }));
  };
  const skip = async () => {
    setAsking(false);
    await writer.flush();
    await skipOnce(records, task.id, fields, now);
  };
  const nextOne = !done && task.repeat ? nextDate(fields, today) : undefined;
  // Each checklist item is its own pair of fields, changed by its key, so two devices (or two quick
  // taps) never overwrite each other's items.
  const removals = usePendingRemove();
  const addItem = () => {
    const text = newItem.trim();
    if (!text) return;
    setNewItem('');
    void writer.change((f) => addListItem(f, text, newUlid(), CHECK_KEYS));
  };

  const addDependency = (depId: string | undefined) => {
    if (!depId) return;
    if (wouldLoop(task.id, depId, byId)) {
      setLoopError(true);
      return;
    }
    setLoopError(false);
    if (!task.dependsOn.includes(depId))
      void writer.change((f) => ({ ...f, dependsOn: [...dependsOnOf(f.dependsOn).filter((x) => x !== depId), depId] }));
  };

  const ticked = task.checklist.filter((c) => c.done).length;
  const end = task.planned ? endTime(task.planned, task.duration) : null;
  const blocked = blocks(task, all);
  /** Deleted ones no longer block anything. */
  const waitsFor = task.dependsOn.flatMap((d) => byId.get(d) ?? []);

  const project = useRecordById(task.project);
  const pane = usePane();
  const [linking, setLinking] = useState(false);
  const canFocus = !!focus && !done && focus.state?.taskId !== task.id;
  const startFocus = () => focus?.start(task.id, task.title);
  usePageActions('Task', [
    ...(canFocus ? [{ label: 'Focus 25 min', icon: ['play_arrow', 'play'] as [string, string], onPress: startFocus, top: true }] : []),
    {
      label: 'Delete task',
      icon: ['delete', 'trash'],
      danger: true,
      onPress: () => (deleting ? undefined : nextOne ? setAsking(true) : setDeleting(true)),
    },
  ]);
  const late = (when?: string) => !!when && !done && dateOf(when) < today;
  const shownDate = (when?: string) => {
    if (!when) return 'None';
    const days = Math.round((parseKey(today).getTime() - parseKey(dateOf(when)).getTime()) / 86_400_000);
    return late(when) && days > 1 ? `${whenLabel(when, now)}, ${days} days ago` : whenLabel(when, now);
  };

  const describe = (
    <>
      {!pane && <SectionTitle title="Description" />}
      <GlassCard style={pane ? styles.under : styles.text}>
        <TextField
          accessibilityLabel="Description"
          placeholder="Add a description"
          multiline
          value={description}
          onFocus={descriptionGuard.onFocus}
          onBlur={descriptionGuard.onBlur}
          onChangeText={(v) => {
            setDescription(v);
            writer.typeBody(v, descriptionBase);
          }}
          {...growText}
          style={[{ minHeight: pane ? 44 : 90, textAlignVertical: 'top' }, !!pane && styles.plain, !!pane && styles.flush]}
        />
        <LinksIn text={description} />
      </GlassCard>
    </>
  );

  const paper = usePaper('content');
  return (
    <View style={styles.fill}>
      <PageScroll
        {...paper}
        title={title}
        contentContainerStyle={[styles.content, { gap: t.space.md }]}
        keyboardShouldPersistTaps="handled"
      >
        {/* The phone has it at the top right (PhonePageMenu). */}
        {pane && canFocus ? (
          <View style={styles.focus}>
            <TextButton label="Focus 25 min" accessibilityLabel={`Focus on ${task.title}`} onPress={startFocus} />
          </View>
        ) : null}
        {from && !done && (
          <ReminderStrip key={from} from={from} now={now} onDone={() => changeStatus('done')} onChange={(fn) => void writer.change(fn)} />
        )}
        <View style={[styles.titleRow, { gap: 8 }, !!pane && styles.hang]}>
          <Pressable
            accessibilityRole="checkbox"
            accessibilityLabel={done ? 'Mark not done' : 'Mark done'}
            accessibilityState={{ checked: done }}
            onPress={() => changeStatus(done ? 'open' : 'done')}
            hitSlop={8}
            style={{ marginTop: 6 }}
          >
            <TickCircle color={isOverdue(task, now) ? t.danger : t.mute} checked={done} size={28} />
          </Pressable>
          <TextField
            accessibilityLabel="Title"
            value={title}
            // A long title wraps instead of running off the edge (Phase 6); it stays one line of text:
            // Enter leaves the field and a pasted line break becomes a space.
            multiline
            submitBehavior="blurAndSubmit"
            onChangeText={(raw) => {
              const v = raw.replace(/\s*\r?\n\s*/g, ' ');
              setTitle(v);
              if (v.trim()) writer.type('title', v.trim(), titleBase); // an emptied title is not saved
            }}
            onFocus={() => {
              titleGuard.onFocus();
              setNaming(true);
            }}
            onBlur={() => {
              titleGuard.onBlur();
              setNaming(false);
              setTitle(title.trim() || task.title);
            }}
            {...grow}
            containerStyle={{ flex: 1 }}
            style={[styles.title, { color: t.onWall }, !naming && styles.plain, !!pane && styles.flush]}
          />
        </View>

        {pane && describe}

        {asking && nextOne ? (
          <Card title="This task repeats">
            <View style={{ gap: 8 }}>
              <Button label={`Only this one, next is ${nextLabel(nextOne, now)}`} variant="secondary" onPress={() => void skip()} />
              <Button
                label="Delete and stop repeating"
                variant="danger"
                disabled={deleting}
                onPress={() => {
                  setAsking(false);
                  setDeleting(true);
                }}
              />
              <Button label="Cancel" variant="secondary" onPress={() => setAsking(false)} />
            </View>
          </Card>
        ) : null}

        <GlassCard style={styles.switches}>
          <Labelled label="Status">
            <Segmented stretch accessibilityLabel="Status" options={STATUSES} value={task.status} onChange={changeStatus} />
          </Labelled>
          <View style={pane ? styles.pair : styles.stack}>
            <Labelled label="Priority">
              <Segmented
                stretch
                accessibilityLabel="Priority"
                options={PRIORITIES}
                value={task.priority}
                onChange={(p) => void writer.change((f) => ({ ...f, priority: p }))}
              />
            </Labelled>
            <Labelled label="Area">
              <Segmented
                stretch
                accessibilityLabel="Area"
                options={AREA_OPTIONS}
                value={task.area ?? ''}
                // Tapped again it is taken away: a task may have no area.
                onChange={(id) => void writer.change((f) => ({ ...f, area: task.area === id ? undefined : id }))}
              />
            </Labelled>
          </View>
        </GlassCard>

        <FieldGroup testID="task-when">
          <FieldRow label="Planned" value={shownDate(task.planned)} warn={!task.due && late(task.planned)}>
            <DateTimeField label="Planned" value={task.planned} onChange={(v) => changeDates({ planned: v })} />
          </FieldRow>
          <FieldRow label="Deadline" value={shownDate(task.due)} warn={isOverdue(task, now)}>
            <DateTimeField label="Due" value={task.due} onChange={(v) => changeDates({ due: v })} />
          </FieldRow>
          {!done && date && <RemindRow task={task} now={now} onChange={(fn) => void writer.change(fn)} />}
          {!done && (
            <FieldRow label="Repeats" value={repeatText(task) ?? 'Never'}>
              <RepeatField
                value={task}
                date={date?.slice(0, 10) ?? today}
                onChange={({ repeat, repeatFrom }) =>
                  void writer.change((f) => {
                    const rule = parseRepeat(repeat);
                    // A repeating task needs a date to go on from.
                    return { ...f, repeat, repeatFrom, due: rule && !f.due && !f.planned ? firstDate(rule, today) : f.due };
                  })
                }
              />
              {nextOne && <Text style={[t.type.small, { color: t.mute }]}>{`After this one: ${nextLabel(nextOne, now)}`}</Text>}
            </FieldRow>
          )}
          <FieldRow label="Duration" value={task.duration ? `${durationLabel(task.duration)}${end ? `, ends at ${end}` : ''}` : 'None'}>
            <View style={styles.chips}>
              {DURATIONS.map((m) => (
                <Chip
                  key={m}
                  label={durationLabel(m)}
                  selected={task.duration === m}
                  onPress={() => void writer.change((f) => ({ ...f, duration: task.duration === m ? undefined : m }))}
                />
              ))}
            </View>
          </FieldRow>
          <FieldRow label="Project" value={project ? <ProjectPill text={recordTitle(project)} /> : 'None'}>
            <RecordPicker
              label="Project"
              value={project ? task.project : undefined}
              onChange={(p) => void writer.change((f) => ({ ...f, project: p }))}
              folders={['projects']}
            />
          </FieldRow>
        </FieldGroup>

        {!pane && describe}

        <SectionTitle title="Checklist" note={task.checklist.length ? `${ticked} of ${task.checklist.length}` : undefined} />
        <GlassCard style={styles.text}>
          {task.checklist.map((item) =>
            removals.removing(item.key) ? (
              <RemovedRow key={item.key} label={item.text} onUndo={() => removals.undo(item.key)} />
            ) : (
              <View key={item.key} style={styles.item}>
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityLabel={item.text}
                  accessibilityState={{ checked: item.done }}
                  onPress={() => void writer.change((f) => tickItem(f, item.key, !item.done, CHECK_KEYS))}
                  hitSlop={6}
                >
                  <TickCircle color={t.fill} checked={item.done} size={22} />
                </Pressable>
                <ChecklistText value={item.text} onSave={(text, base) => writer.type(itemKey(item.key, CHECK_KEYS), text, base)} />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${item.text}`}
                  hitSlop={8}
                  onPress={() => removals.remove(item.key, () => void writer.change((f) => removeItem(f, item.key, CHECK_KEYS)))}
                >
                  <Text style={{ color: t.mute, fontSize: 18 }}>×</Text>
                </Pressable>
              </View>
            ),
          )}
          <TextField
            accessibilityLabel="Add to checklist"
            placeholder="Add an item"
            value={newItem}
            onChangeText={setNewItem}
            onSubmitEditing={addItem}
            blurOnSubmit={false}
          />
        </GlassCard>

        <SectionTitle
          title="Linked"
          right={!linked && <TextButton label={linking ? 'Cancel' : 'New link'} onPress={() => setLinking(!linking)} />}
        />
        <GlassCard style={styles.text}>
          {linked ? (
            <View style={styles.item}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Open ${recordTitle(linked)}`}
                onPress={() => onOpenRecord(linked)}
                style={styles.linked}
              >
                <Text numberOfLines={2} style={[t.type.body, { color: t.link }]}>
                  {recordTitle(linked)}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Clear Linked"
                hitSlop={8}
                onPress={() => void writer.change((f) => ({ ...f, linked: undefined }))}
              >
                <Text style={{ color: t.mute, fontSize: 18 }}>×</Text>
              </Pressable>
            </View>
          ) : linking ? (
            <RecordPicker
              label="Linked"
              value={undefined}
              onChange={(l) => {
                setLinking(false);
                void writer.change((f) => ({ ...f, linked: l }));
              }}
              folders={['notes', 'inbox', 'tasks', 'projects']}
            />
          ) : (
            <Text style={[t.type.body, { color: t.mute }]}>Nothing linked yet.</Text>
          )}
        </GlassCard>

        {warnings(task, byId).map((w) => (
          <Text key={w} style={[t.type.small, { color: t.onWallDanger }]}>
            {w}
          </Text>
        ))}
        <FieldGroup testID="task-more">
          <FieldRow label="Depends on" value={waitsFor.length ? waitsFor.map((d) => d.title).join(', ') : 'Nothing'}>
            {waitsFor.map((dep) => (
              <View key={dep.id} style={styles.item}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Open ${dep.title}`}
                  onPress={() => onOpenTask(dep.id)}
                  style={{ flex: 1 }}
                >
                  <Text style={[t.type.body, { color: dep.status === 'done' ? t.mute : t.ink }]}>{dep.title}</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${dep.title}`}
                  hitSlop={8}
                  onPress={() => void writer.change((f) => ({ ...f, dependsOn: dependsOnOf(f.dependsOn).filter((x) => x !== dep.id) }))}
                >
                  <Text style={{ color: t.mute, fontSize: 18 }}>×</Text>
                </Pressable>
              </View>
            ))}
            <RecordPicker
              label="Depends on"
              value={undefined}
              onChange={addDependency}
              folders={['tasks']}
              filter={(e) =>
                e.fields.id !== task.id &&
                e.fields.status !== 'done' &&
                !task.dependsOn.includes(String(e.fields.id)) &&
                (!task.project || e.fields.project === task.project)
              }
            />
            {loopError && <Text style={[t.type.small, { color: t.danger }]}>That would make a loop</Text>}
          </FieldRow>
          {(helper || task.eventId) && (
            <FieldRow label="Calendar" value={task.eventId ? 'Has an event' : 'No event'}>
              <MakeEvent
                task={task}
                body={description}
                onOpenEvent={onOpenEvent}
                onMade={async (eventCalendar, eventId) => {
                  await writer.flush();
                  await records.update(task.id, (f) => ({ ...f, eventId, eventCalendar })); // a failure reaches Make event
                }}
              />
            </FieldRow>
          )}
        </FieldGroup>

        {blocked.length > 0 && (
          <Section title="Blocks">
            {blocked.map((b) => (
              <Pressable key={b.id} accessibilityRole="button" accessibilityLabel={`Open ${b.title}`} onPress={() => onOpenTask(b.id)}>
                <Text style={[t.type.body, { color: t.link }]}>{b.title}</Text>
              </Pressable>
            ))}
          </Section>
        )}

        <FilesSection owner="tasks" id={task.id} fields={fields} client={files} onChange={(fn) => records.update(task.id, fn)} />

        {task.focusMinutes > 0 ? <Text style={[t.type.small, { color: t.onWall2 }]}>Focused {task.focusMinutes} min</Text> : null}
        {task.source && <Text style={[t.type.small, { color: t.onWall2 }]}>{`From ${task.source}`}</Text>}
      </PageScroll>
      {deleting && (
        <UndoToast
          message="Task deleted"
          onUndo={() => setDeleting(false)}
          onDone={() => {
            setDeleting(false);
            deletingRef.current = false;
            void saveOrTell('Task not deleted', removeTask).then(onBack);
          }}
        />
      )}
    </View>
  );
}

/** A switch under its name. */
function Labelled({ label, children }: { label: string; children: React.ReactNode }) {
  const t = useTheme();
  return (
    <View style={styles.labelled}>
      <Text style={[t.type.small, { color: t.mute }]}>{label}</Text>
      {children}
    </View>
  );
}

export function ChecklistText({ value, onSave }: { value: string; onSave: (text: string, base: string) => void }) {
  const t = useTheme();
  const [text, setText, guard, base] = useTyped(value);
  const save = () => {
    const next = text.trim();
    if (next && next !== value) onSave(next, base);
    return !!next;
  };
  const commit = () => {
    guard.onBlur();
    if (!save()) setText(value);
  };
  // The page hidden while typing (the app switched away) saves too; it is not a blur on every phone.
  usePageHide(save);
  return (
    <TextField
      accessibilityLabel={`Edit ${value}`}
      value={text}
      onChangeText={setText}
      onFocus={guard.onFocus}
      onBlur={commit}
      onSubmitEditing={commit}
      containerStyle={{ flex: 1 }}
      style={{ color: t.ink }}
    />
  );
}

const styles = StyleSheet.create({
  // On the ⋯ button's row, over the title.
  focus: { position: 'absolute', top: 12, left: 48 },
  switches: { paddingHorizontal: 16, paddingVertical: 14, gap: 14 },
  labelled: { gap: 6, flex: 1, minWidth: 0 },
  pair: { flexDirection: 'row', gap: 24 },
  stack: { gap: 14 },
  text: { paddingHorizontal: 16, paddingVertical: 14, gap: 8 },
  linked: { flex: 1, minHeight: 44, justifyContent: 'center' },
  fill: { flex: 1 },
  content: { padding: 16, paddingBottom: 140, maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center' },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start' },
  title: { fontSize: 26, lineHeight: 32, fontWeight: '700', letterSpacing: -0.5, paddingVertical: 3, paddingHorizontal: 8, minHeight: 40 },
  // The PC: the circle hangs left of the column, the words line up with the fields.
  hang: { marginLeft: -36 },
  flush: { paddingHorizontal: 0 },
  under: { paddingVertical: 0, marginTop: -8, gap: 4 },
  // A heading until it is being changed.
  plain: { backgroundColor: 'transparent', borderColor: 'transparent' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
