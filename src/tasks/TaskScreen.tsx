// One task (spec 8.5 "Task screen"): status and priority, area, project, linked record, a big tick;
// the description; Planned and Due with a duration and its end time; the checklist; what it
// depends on (loops refused) and what it blocks; Delete with Undo. Everything saves as you go.
import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../ui/Pressable';
import type { IndexEntry } from '../data/fileIndex';
import { dayKey } from '../days/dates';
import { useFocus } from '../focus/FocusProvider';
import { newUlid } from '../model/note';
import { RemovedRow, usePendingRemove } from '../ui/PendingRemove';
import { addItem as addListItem, CHECK_KEYS, removeItem, itemKey, tickItem } from './lists';
import { RecordPicker, recordTitle } from '../records/RecordPicker';
import { useRecordWriter } from '../records/useRecordWriter';
import { useRecordById, useRecordList, useRecords } from '../records/useRecords';
import { AREAS } from '../settings/sharedSettings';
import { Card } from '../ui/Card';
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
import { followDate, RepeatField } from './RepeatField';
import { nextLabel, setStatus } from './tickTask';
import { nextDate } from './repeating';
import { FilesSection } from '../files/FilesSection';
import { forgetFiles } from '../files/owedFolders';
import { useNotesStore } from '../notes/NotesContext';
import { useFilesClient } from '../files/useFilesClient';
import type { RecordFields } from '../records/records';
import { blocks, dependsOnOf, DURATIONS, durationLabel, endTime, toTask, warnings, wouldLoop, type Task } from './task';
import { PAGE_MAX } from '@/src/ui/pageWidth';
import { LinksIn } from '../ui/LinksIn';
import { PageScroll } from '../ui/PageScroll';
import { offerUndo, saveOrTell } from '../ui/notice';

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

export function TaskScreen({ id, ...nav }: { id: string } & Nav) {
  const entry = useRecordById(id);
  if (!entry || entry.folder !== 'tasks') {
    return <MissingRecord what="task" onBack={nav.onBack} />;
  }
  return <TaskForm key={id} task={toTask(entry)} fields={entry.fields} {...nav} />;
}

function TaskForm({ task, fields, onBack, onOpenTask, onOpenRecord, onOpenEvent }: { task: Task; fields: RecordFields } & Nav) {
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
  const [description, setDescription, descriptionGuard, descriptionBase] = useTyped(task.body);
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
    void writer.change((f) => ({ ...f, ...dates, repeat: task.repeat ? followDate(task.repeat, date, after) : f.repeat }));
  };
  // "Only this one": the task goes to its next date, and Undo gives it back as it was.
  const skip = async () => {
    setAsking(false);
    await writer.flush();
    await saveOrTell(
      'Task not moved',
      async () => {
        const next = await records.skipTask(task.id, today);
        if (!next) return;
        const back = Object.fromEntries(Object.entries(fields).filter(([k]) => /^(checked-|status$|due$|planned$|event)/.test(k)));
        offerUndo(
          `Left out. Next one: ${nextLabel(next, now)}`,
          () =>
            void saveOrTell(
              'Task not moved',
              () => records.update(task.id, (f) => ({ ...f, due: undefined, planned: undefined, ...back })),
              { key: task.id },
            ),
        );
      },
      { key: task.id },
    );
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

  return (
    <View style={styles.fill}>
      <PageScroll title={title} contentContainerStyle={[styles.content, { gap: t.space.md }]} keyboardShouldPersistTaps="handled">
        <View style={[styles.titleRow, { gap: t.space.sm }]}>
          <Pressable
            accessibilityRole="checkbox"
            accessibilityLabel={done ? 'Mark not done' : 'Mark done'}
            accessibilityState={{ checked: done }}
            onPress={() => changeStatus(done ? 'open' : 'done')}
            hitSlop={6}
          >
            <TickCircle color={t.fill} checked={done} size={34} />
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
            onFocus={titleGuard.onFocus}
            onBlur={() => {
              titleGuard.onBlur();
              setTitle(title.trim() || task.title);
            }}
            {...grow}
            containerStyle={{ flex: 1 }}
            style={styles.title}
          />
        </View>

        <Segmented accessibilityLabel="Status" options={STATUSES} value={task.status} onChange={changeStatus} />
        <View style={{ gap: 6 }}>
          <Text style={[t.type.small, { color: t.mute }]}>Priority</Text>
          <Segmented
            size="small"
            accessibilityLabel="Priority"
            options={PRIORITIES}
            value={task.priority}
            onChange={(p) => void writer.change((f) => ({ ...f, priority: p }))}
          />
        </View>
        {focus && (!done || task.focusMinutes > 0) ? (
          <View style={[styles.focusRow, { gap: t.space.sm }]}>
            {!done && focus.state?.taskId !== task.id ? (
              <Button
                variant="secondary"
                label="▶ Focus 25 min"
                accessibilityLabel={`Focus on ${task.title}`}
                onPress={() => focus.start(task.id, task.title)}
              />
            ) : null}
            {task.focusMinutes > 0 ? <Text style={[t.type.small, { color: t.mute }]}>Focused {task.focusMinutes} min</Text> : null}
          </View>
        ) : null}
        <View style={{ gap: 6 }}>
          <Text style={[t.type.small, { color: t.mute }]}>Area</Text>
          <View style={styles.chips}>
            {AREAS.map((a) => (
              <Chip
                key={a.id}
                label={a.name}
                selected={task.area === a.id}
                onPress={() => void writer.change((f) => ({ ...f, area: task.area === a.id ? undefined : a.id }))}
              />
            ))}
          </View>
        </View>

        <Section title="Project">
          <RecordPicker
            label="Project"
            value={task.project}
            onChange={(p) => void writer.change((f) => ({ ...f, project: p }))}
            folders={['projects']}
          />
        </Section>
        <Section
          title="Linked"
          right={
            linked ? (
              <Button
                label="Open"
                variant="secondary"
                accessibilityLabel={`Open ${recordTitle(linked)}`}
                onPress={() => onOpenRecord(linked)}
              />
            ) : undefined
          }
        >
          <RecordPicker
            label="Linked"
            value={linked ? task.linked : undefined}
            onChange={(l) => void writer.change((f) => ({ ...f, linked: l }))}
            folders={['notes', 'inbox', 'tasks', 'projects']}
          />
        </Section>

        <Section title="Description">
          <TextField
            accessibilityLabel="Description"
            placeholder="Details, links, notes"
            multiline
            value={description}
            onFocus={descriptionGuard.onFocus}
            onBlur={descriptionGuard.onBlur}
            onChangeText={(v) => {
              setDescription(v);
              writer.typeBody(v, descriptionBase);
            }}
            style={{ minHeight: 90, textAlignVertical: 'top' }}
          />
          <LinksIn text={description} />
        </Section>

        <Section title="When">
          <Text style={[t.type.small, { color: t.mute }]}>Planned</Text>
          <DateTimeField label="Planned" value={task.planned} onChange={(v) => changeDates({ planned: v })} />
          <Text style={[t.type.small, { color: t.mute }]}>Due</Text>
          <DateTimeField label="Due" value={task.due} onChange={(v) => changeDates({ due: v })} />
          {!done && (
            <>
              <Text style={[t.type.small, { color: t.mute }]}>Repeats</Text>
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
            </>
          )}
          <Text style={[t.type.small, { color: t.mute }]}>Duration</Text>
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
          {end && <Text style={[t.type.small, { color: t.mute }]}>{`Ends at ${end}`}</Text>}
        </Section>

        {(helper || task.eventId) && (
          <Section title="Calendar">
            <MakeEvent
              task={task}
              body={description}
              onOpenEvent={onOpenEvent}
              onMade={async (eventCalendar, eventId) => {
                await writer.flush();
                await records.update(task.id, (f) => ({ ...f, eventId, eventCalendar })); // a failure reaches Make event
              }}
            />
          </Section>
        )}

        <Section
          title="Checklist"
          right={
            task.checklist.length ? (
              <Text style={[t.type.small, { color: t.mute }]}>{`${ticked} of ${task.checklist.length}`}</Text>
            ) : undefined
          }
        >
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
        </Section>

        <Section title="Depends on">
          {task.dependsOn.map((depId) => {
            const dep = byId.get(depId);
            if (!dep) return null; // deleted: it no longer blocks anything
            return (
              <View key={depId} style={styles.item}>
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
                  onPress={() => void writer.change((f) => ({ ...f, dependsOn: dependsOnOf(f.dependsOn).filter((x) => x !== depId) }))}
                >
                  <Text style={{ color: t.mute, fontSize: 18 }}>×</Text>
                </Pressable>
              </View>
            );
          })}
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
          {warnings(task, byId).map((w) => (
            <Text key={w} style={[t.type.small, { color: t.danger }]}>
              {w}
            </Text>
          ))}
        </Section>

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

        {task.source && <Text style={[t.type.small, { color: t.mute }]}>{`From ${task.source}`}</Text>}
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
        ) : (
          <Button
            label="Delete task"
            variant="danger"
            disabled={deleting}
            onPress={() => (nextOne ? setAsking(true) : setDeleting(true))}
          />
        )}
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
  focusRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' },
  fill: { flex: 1 },
  content: { padding: 16, paddingBottom: 140, maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center' },
  titleRow: { flexDirection: 'row', alignItems: 'center' },
  title: { fontSize: 20, fontWeight: '700' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
