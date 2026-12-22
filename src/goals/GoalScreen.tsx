// One goal (spec 8.15), in the spec's order: name; area; year and quarter; status; deadline; Why;
// Measure; Key results (or, with none, Progress); the achieved date; Context (the area's tasks and
// projects). Choices save at once, typed text after a short pause; key results are keyed field pairs,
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
import { TaskRow } from '../tasks/TaskRow';
import { useTasks } from '../tasks/TasksScreen';
import { dateOf } from '../tasks/task';
import { ArrowButton } from '../ui/ArrowButton';
import { Button, Chip, Segmented, TextField } from '../ui/controls';
import { TickCircle } from '../ui/HabitRows';
import { MissingRecord } from '../ui/MissingRecord';
import { RemovedRow, usePendingRemove } from '../ui/PendingRemove';
import { GlassCard } from '../ui/glass';
import { CardGrid, Span } from '../ui/CardGrid';
import { ProgressRing } from '../ui/ProgressRing';
import { UndoToast } from '../ui/UndoToast';
import { useNow } from '../ui/useNow';
import { useTheme } from '../ui/useTheme';
import { goalProgress, KR_KEYS, toGoal, withGoalStatus, type Goal } from './goal';
import { PAGE_MAX } from '@/src/ui/pageWidth';
import { PageScroll } from '../ui/PageScroll';
import { saveOrTell } from '../ui/notice';
import { shrink } from '../ui/press';
import { SECTION_HEADING } from '../ui/heading';

const STATUSES = [
  { value: 'active', label: 'Active' },
  { value: 'done', label: 'Done' },
  { value: 'dropped', label: 'Dropped' },
] as const;
const STEPS = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100];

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
  const [name, setName, nameGuard, nameBase] = useTyped(g.name);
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

  return (
    <View style={styles.fill}>
      <PageScroll title={name} contentContainerStyle={[styles.content, { gap: t.space.md }]} keyboardShouldPersistTaps="handled">
        <GlassCard style={[styles.hero, { gap: t.space.lg }]}>
          <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 260, minWidth: 0, gap: t.space.md }}>
            <TextField
              accessibilityLabel="Name"
              value={name}
              onChangeText={(v) => {
                setName(v);
                if (v.trim()) writer.type('name', v.trim(), nameBase);
              }}
              onFocus={nameGuard.onFocus}
              onBlur={() => {
                nameGuard.onBlur();
                setName(name.trim() || g.name);
              }}
              style={styles.name}
            />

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

            <View style={[styles.row, { gap: t.space.sm }]}>
              <ArrowButton dir="left" label="Previous year" size={36} onPress={() => setYear(g.year - 1)} />
              <Text {...SECTION_HEADING} style={[t.type.section, { color: t.ink }]}>
                {String(g.year)}
              </Text>
              <ArrowButton dir="right" label="Next year" size={36} onPress={() => setYear(g.year + 1)} />
            </View>
            <View style={styles.chips}>
              {['Whole year', 'Q1', 'Q2', 'Q3', 'Q4'].map((label, q) => (
                <Chip key={label} label={label} selected={quarterNo === q} onPress={() => setQuarter(q)} />
              ))}
            </View>

            <Segmented
              accessibilityLabel="Status"
              options={STATUSES}
              value={g.status}
              onChange={(s) => void writer.change((f) => withGoalStatus(f, s, dayKey(new Date())))}
            />

            <View style={[styles.row, { gap: t.space.md, flexWrap: 'wrap' }]}>
              <View style={{ gap: 4 }}>
                <Text style={[t.type.small, { color: t.mute }]}>Deadline</Text>
                <DateText label="Deadline" value={g.deadline} onSave={(v) => void writer.change((f) => ({ ...f, deadline: v }))} />
              </View>
              {g.status === 'done' && (
                <View style={{ gap: 4 }}>
                  <Text style={[t.type.small, { color: t.mute }]}>Achieved</Text>
                  <DateText label="Achieved" value={g.achieved} onSave={(v) => void writer.change((f) => ({ ...f, achieved: v }))} />
                </View>
              )}
            </View>
          </View>
          <View style={{ alignItems: 'center', gap: 4 }}>
            <ProgressRing percent={goalProgress(g)} size={120} stroke={12} />
            <Text style={[t.type.small, { color: t.mute }]}>
              {g.keyResults.length ? `${g.keyResults.filter((k) => k.done).length} of ${g.keyResults.length} results` : 'progress'}
            </Text>
          </View>
        </GlassCard>

        <CardGrid>
          <Span s={7}>
            <View style={{ gap: t.space.md }}>
              <Section
                title="Key results"
                right={
                  g.keyResults.length ? (
                    <Text
                      style={[t.type.small, { color: t.mute }]}
                    >{`${g.keyResults.filter((k) => k.done).length} of ${g.keyResults.length}`}</Text>
                  ) : undefined
                }
              >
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
                <TextField
                  accessibilityLabel="Add a key result"
                  placeholder="Add a key result"
                  value={newKr}
                  onChangeText={setNewKr}
                  onSubmitEditing={addKr}
                  blurOnSubmit={false}
                />
              </Section>

              {g.keyResults.length === 0 && (
                <Section title="Progress">
                  <View style={[styles.row, { gap: 4 }]}>
                    {STEPS.map((p) => {
                      const on = p <= goalProgress(g) && !(p === 0 && goalProgress(g) === 0);
                      return (
                        <Pressable
                          key={p}
                          accessibilityRole="button"
                          accessibilityLabel={`Progress ${p} %`}
                          accessibilityState={{ selected: p === goalProgress(g) }}
                          onPress={() => void writer.change((f) => ({ ...f, progress: p }))}
                          hitSlop={4}
                          style={[styles.step, { backgroundColor: on ? t.fill : t.line, borderRadius: t.radii.pill }]}
                        />
                      );
                    })}
                  </View>
                  <Text style={[t.type.small, { color: t.mute }]}>Tap how far along you are. Key results, once added, decide instead.</Text>
                </Section>
              )}
            </View>
          </Span>
          <Span s={5}>
            <View style={{ gap: t.space.md }}>
              <Section title="Why">
                <TextField
                  accessibilityLabel="Why"
                  placeholder="Why does this matter?"
                  multiline
                  value={why}
                  onFocus={whyGuard.onFocus}
                  onBlur={whyGuard.onBlur}
                  onChangeText={(v) => {
                    setWhy(v);
                    writer.type('why', v, whyBase);
                  }}
                  style={styles.multi}
                />
              </Section>
              <Section title="Measure">
                <TextField
                  accessibilityLabel="Measure"
                  placeholder="How will you know?"
                  multiline
                  value={measure}
                  onFocus={measureGuard.onFocus}
                  onBlur={measureGuard.onBlur}
                  onChangeText={(v) => {
                    setMeasure(v);
                    writer.type('measure', v, measureBase);
                  }}
                  style={styles.multi}
                />
              </Section>
            </View>
          </Span>
          {(areaTasks.length > 0 || areaProjects.length > 0) && (
            <Span>
              <Section title="Context">
                {areaProjects.map((p) => (
                  <Pressable
                    key={p.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Open ${p.name}`}
                    onPress={() => onOpenProject(p.id)}
                    style={({ pressed }) => [styles.link, shrink(pressed)]}
                  >
                    <Text numberOfLines={1} style={[t.type.body, { color: t.link }]}>
                      {p.name}
                    </Text>
                  </Pressable>
                ))}
                {areaTasks.map((x) => (
                  <TaskRow key={x.id} task={x} now={now} onOpen={onOpenTask} />
                ))}
              </Section>
            </Span>
          )}
        </CardGrid>

        <Button label="Delete goal" variant="danger" disabled={deleting} onPress={() => setDeleting(true)} />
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
  hero: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  fill: { flex: 1 },
  content: { padding: 16, paddingBottom: 120, maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center' },
  row: { flexDirection: 'row', alignItems: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  name: { fontSize: 22, fontWeight: '700' },
  multi: { minHeight: 60, textAlignVertical: 'top' },
  item: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  step: { flex: 1, height: 22, minWidth: 14 },
  link: { minHeight: 36, justifyContent: 'center' },
});
