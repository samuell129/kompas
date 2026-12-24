// One goal (spec 8.15; Apple redesign, 24 Dec 2026): name and progress; Key results; period, status, deadline, achieved
// date and area as lines; Why; Measure; the area's projects and tasks. Delete is in the ⋯ menu. Choices save at once, typed text after a short pause; key results are keyed field pairs,
// so ticking on two devices merges.
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../ui/Pressable';
import { dayKey } from '../days/dates';
import { newUlid } from '../model/note';
import { DateText } from '../projects/ProjectScreen';
import { useProjects } from '../projects/ProjectsScreen';
import { useRecordWriter } from '../records/useRecordWriter';
import { useRecordById, useRecords } from '../records/useRecords';
import { AREAS } from '../settings/sharedSettings';
import { addItem, removeItem, itemKey, tickItem } from '../tasks/lists';
import { ChecklistText, Section } from '../tasks/TaskScreen';
import { useTyped } from '../ui/useTyped';
import { TaskRow, whenLabel } from '../tasks/TaskRow';
import { useTasks } from '../tasks/TasksScreen';
import { dateOf } from '../tasks/task';
import { ArrowButton } from '../ui/ArrowButton';
import { Chip, Segmented, TextField } from '../ui/controls';
import { TickCircle } from '../ui/HabitRows';
import { MissingRecord } from '../ui/MissingRecord';
import { RemovedRow, usePendingRemove } from '../ui/PendingRemove';
import { GlassCard } from '../ui/glass';
import { ProgressRing } from '../ui/ProgressRing';
import { UndoToast } from '../ui/UndoToast';
import { useNow } from '../ui/useNow';
import { useTheme } from '../ui/useTheme';
import { goalProgress, KR_KEYS, toGoal, withGoalStatus, type Goal } from './goal';
import { PAGE_MAX } from '@/src/ui/pageWidth';
import { PageScroll } from '../ui/PageScroll';
import { saveOrTell } from '../ui/notice';
import { projectProgress } from '../projects/project';
import { FieldGroup, FieldRow } from '../ui/FieldRow';
import { usePageActions } from '../ui/pageActions';
import { NavRow, RowGroup } from '../ui/Rows';
import { SectionTitle, TextButton } from '../ui/SectionTitle';
import { PLAIN_FIELD, TitleField } from '../ui/TitleField';
import { usePane } from '../ui/useWindowSize';
import { NOT_PRINTED, usePaper } from '../ui/paper';

const STATUSES = [
  { value: 'active', label: 'Active' },
  { value: 'done', label: 'Done' },
  { value: 'dropped', label: 'Dropped' },
] as const;
const STEPS = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100];

type Nav = { onBack: () => void; onOpenTask: (id: string) => void; onOpenProject: (id: string) => void };

export function GoalScreen({ id, ...nav }: { id: string } & Nav) {
  const entry = useRecordById(id);
  if (!entry || entry.folder !== 'goals') return <MissingRecord what="goal" onBack={nav.onBack} />;
  return <GoalForm key={id} goal={toGoal(entry)} {...nav} />;
}

function GoalForm({ goal: g, onBack, onOpenTask, onOpenProject }: { goal: Goal } & Nav) {
  const t = useTheme();
  const now = useNow(60_000);
  const writer = useRecordWriter(g.id);
  const records = useRecords();
  const removals = usePendingRemove();
  const tasks = useTasks();
  const projects = useProjects();
  const [why, setWhy, whyGuard, whyBase] = useTyped(g.why ?? '');
  const [measure, setMeasure, measureGuard, measureBase] = useTyped(g.measure ?? '');
  const [newKr, setNewKr] = useState('');
  const quarterNo = g.quarter ? Number(g.quarter.slice(-1)) : 0;

  // Leaving the screen while the Undo toast is up deletes the goal then, as for a project.
  const [deleting, setDeleting] = useState(false);
  const deletingRef = useRef(false);
  useEffect(() => {
    deletingRef.current = deleting;
  }, [deleting]);
  useEffect(
    () => () => {
      if (deletingRef.current) void saveOrTell('Goal not deleted', () => records.remove(g.id));
    },
    [records, g.id],
  );

  const setYear = (year: number) => void writer.change((f) => ({ ...f, year, quarter: quarterNo ? `${year}-Q${quarterNo}` : undefined }));
  const setQuarter = (q: number) => void writer.change((f) => ({ ...f, quarter: q ? `${g.year}-Q${q}` : undefined }));
  const addKr = () => {
    const text = newKr.trim();
    if (!text) return;
    setNewKr('');
    void writer.change((f) => addItem(f, text, newUlid(), KR_KEYS));
  };

  // The context: the area's open tasks due this year, and its active projects.
  const areaTasks = g.area
    ? tasks.filter((x) => x.area === g.area && x.status !== 'done' && !!x.due && dateOf(x.due).startsWith(String(g.year)))
    : [];
  const areaProjects = g.area ? projects.filter((p) => p.area === g.area && p.status === 'active') : [];

  const pane = usePane();
  usePageActions('Goal', [
    { label: 'Delete goal', icon: ['delete', 'trash'], danger: true, onPress: () => (deleting ? undefined : setDeleting(true)) },
  ]);
  const progress = goalProgress(g);
  const [addingKr, setAddingKr] = useState(false);
  const done = g.keyResults.filter((k) => k.done).length;
  const statusName = STATUSES.find((x) => x.value === g.status)!.label;
  const late = g.status === 'active' && !!g.deadline && dateOf(g.deadline) < dayKey(now);
  const title = <TitleField name={g.name} onType={(v, base) => writer.type('name', v, base)} />;
  const ring = <ProgressRing percent={progress} size={72} stroke={7} />;
  const count = `${done} of ${g.keyResults.length} key results`;
  const steps =
    g.keyResults.length === 0 ? (
      <View style={{ gap: 6 }}>
        <View style={styles.steps}>
          {STEPS.map((p) => (
            <Pressable
              key={p}
              accessibilityRole="button"
              accessibilityLabel={`Progress ${p} %`}
              accessibilityState={{ selected: p === progress }}
              // The one that says the progress, tapped again, takes its step back: that is the way to 0.
              onPress={() => void writer.change((f) => ({ ...f, progress: p === progress ? p - 10 : p }))}
              style={styles.stepHit}
            >
              <View style={[styles.step, { backgroundColor: p <= progress ? t.fill : t.line }]} />
            </Pressable>
          ))}
        </View>
        {pane && (
          <Text {...NOT_PRINTED} style={[t.type.small, { color: t.mute }]}>
            Tap how far along you are.
          </Text>
        )}
      </View>
    ) : null;
  const words = (label: string, placeholder: string, value: string, set: (v: string) => void, guard: typeof whyGuard) => (
    <GlassCard style={pane ? styles.flat : styles.words}>
      <TextField
        accessibilityLabel={label}
        placeholder={placeholder}
        multiline
        value={value}
        onFocus={guard.onFocus}
        onBlur={guard.onBlur}
        onChangeText={set}
        style={[styles.multi, PLAIN_FIELD]}
      />
    </GlassCard>
  );

  const paper = usePaper('content');
  return (
    <View style={styles.fill}>
      <PageScroll
        {...paper}
        title={g.name}
        contentContainerStyle={[styles.content, { gap: t.space.md }]}
        keyboardShouldPersistTaps="handled"
      >
        {pane ? (
          <>
            <View style={[styles.row, { gap: t.space.lg }]}>
              {ring}
              <View style={{ flex: 1, minWidth: 0 }}>
                {title}
                {g.keyResults.length > 0 && <Text style={[t.type.small, { color: t.mute }]}>{count}</Text>}
              </View>
            </View>
            {steps}
          </>
        ) : (
          <>
            {title}
            <GlassCard style={{ gap: t.space.sm }}>
              <View style={[styles.row, { gap: t.space.md }]}>
                {ring}
                <Text {...(!g.keyResults.length && NOT_PRINTED)} style={[t.type.body, { color: t.mute, flex: 1 }]}>
                  {g.keyResults.length ? count : 'Tap how far along you are.'}
                </Text>
              </View>
              {steps}
            </GlassCard>
          </>
        )}

        <SectionTitle
          title="Key results"
          note={g.keyResults.length ? `${done} of ${g.keyResults.length}` : undefined}
          right={<TextButton label={addingKr ? 'Done' : 'New key result'} onPress={() => setAddingKr(!addingKr)} />}
        />
        <GlassCard style={{ gap: 8 }}>
          {g.keyResults.map((k) =>
            removals.removing(k.key) ? (
              <RemovedRow key={k.key} label={k.text} onUndo={() => removals.undo(k.key)} />
            ) : (
              <View key={k.key} style={styles.item}>
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityLabel={k.text}
                  accessibilityState={{ checked: k.done }}
                  onPress={() => void writer.change((f) => tickItem(f, k.key, !k.done, KR_KEYS))}
                  hitSlop={6}
                >
                  <TickCircle color={t.fill} checked={k.done} size={22} />
                </Pressable>
                <ChecklistText value={k.text} onSave={(text, base) => writer.type(itemKey(k.key, KR_KEYS), text, base)} />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${k.text}`}
                  hitSlop={8}
                  onPress={() => removals.remove(k.key, () => void writer.change((f) => removeItem(f, k.key, KR_KEYS)))}
                >
                  <Text style={{ color: t.mute, fontSize: 18 }}>×</Text>
                </Pressable>
              </View>
            ),
          )}
          {g.keyResults.length === 0 && !addingKr && (
            <Text style={[t.type.body, { color: t.mute }]}>No key results yet. Once you add one, it decides the progress.</Text>
          )}
          {addingKr && (
            <TextField
              autoFocus
              accessibilityLabel="Add a key result"
              placeholder="Add a key result"
              value={newKr}
              onChangeText={setNewKr}
              onSubmitEditing={addKr}
              blurOnSubmit={false}
            />
          )}
        </GlassCard>

        <FieldGroup>
          <FieldRow label="Period" value={quarterNo ? `Q${quarterNo} ${g.year}` : `${g.year}, whole year`}>
            <View style={[styles.row, { gap: t.space.sm }]}>
              <ArrowButton dir="left" label="Previous year" size={36} onPress={() => setYear(g.year - 1)} />
              <Text style={[t.type.body, { color: t.ink, fontWeight: '600' }]}>{String(g.year)}</Text>
              <ArrowButton dir="right" label="Next year" size={36} onPress={() => setYear(g.year + 1)} />
            </View>
            <View style={styles.chips}>
              {['Whole year', 'Q1', 'Q2', 'Q3', 'Q4'].map((label, q) => (
                <Chip key={label} label={label} selected={quarterNo === q} onPress={() => setQuarter(q)} />
              ))}
            </View>
          </FieldRow>
          <FieldRow label="Status" value={statusName}>
            <Segmented
              accessibilityLabel="Status"
              options={STATUSES}
              value={g.status}
              onChange={(s) => void writer.change((f) => withGoalStatus(f, s, dayKey(new Date())))}
            />
          </FieldRow>
          <FieldRow label="Deadline" value={g.deadline ? whenLabel(g.deadline, now) : 'None'} warn={late}>
            <DateText label="Deadline" value={g.deadline} onSave={(v) => void writer.change((f) => ({ ...f, deadline: v }))} />
          </FieldRow>
          {g.status === 'done' && (
            <FieldRow label="Achieved" value={g.achieved ? whenLabel(g.achieved, now) : 'None'}>
              <DateText label="Achieved" value={g.achieved} onSave={(v) => void writer.change((f) => ({ ...f, achieved: v }))} />
            </FieldRow>
          )}
          <FieldRow label="Area" value={AREAS.find((a) => a.id === g.area)?.name ?? 'None'}>
            <View style={styles.chips}>
              {AREAS.map((a) => (
                <Chip
                  key={a.id}
                  label={a.name}
                  selected={g.area === a.id}
                  onPress={() => void writer.change((f) => ({ ...f, area: g.area === a.id ? undefined : a.id }))}
                />
              ))}
            </View>
          </FieldRow>
        </FieldGroup>

        <SectionTitle title="Why" />
        {words(
          'Why',
          'Why does this matter?',
          why,
          (v) => {
            setWhy(v);
            writer.type('why', v, whyBase);
          },
          whyGuard,
        )}
        <SectionTitle title="Measure" />
        {words(
          'Measure',
          'How will you know?',
          measure,
          (v) => {
            setMeasure(v);
            writer.type('measure', v, measureBase);
          },
          measureGuard,
        )}

        {areaProjects.length > 0 && (
          <RowGroup title="Projects">
            {areaProjects.map((p) => (
              <NavRow
                key={p.id}
                title={p.name}
                value={`${projectProgress(p, tasks).percent} %`}
                label={`Open ${p.name}`}
                onPress={() => onOpenProject(p.id)}
              />
            ))}
          </RowGroup>
        )}
        {areaTasks.length > 0 && (
          <Section title="Tasks">
            {areaTasks.map((x) => (
              <TaskRow key={x.id} task={x} now={now} onOpen={onOpenTask} />
            ))}
          </Section>
        )}
      </PageScroll>
      {deleting && (
        <UndoToast
          message="Goal deleted"
          onUndo={() => setDeleting(false)}
          onDone={() => {
            setDeleting(false);
            deletingRef.current = false;
            void saveOrTell('Goal not deleted', () => records.remove(g.id)).then(onBack);
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { padding: 16, paddingBottom: 120, maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center' },
  row: { flexDirection: 'row', alignItems: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  // The phone: the words of the field stand under the page's edge, not its frame.
  words: { paddingHorizontal: 16, paddingVertical: 8 },
  flat: { paddingVertical: 0, marginTop: -8 },
  multi: { minHeight: 44, textAlignVertical: 'top' },
  item: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  steps: { flexDirection: 'row', gap: 4, marginVertical: -14 },
  stepHit: { flex: 1, height: 44, justifyContent: 'center' },
  step: { height: 10, borderRadius: 999 },
});
