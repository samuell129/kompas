// One routine (spec 8.12): its name and Sets / AMRAP switch, the stats, Start, its fields, the
// exercises (edited in place, moved, deleted with Undo, + Add exercise), the last 8 sessions,
// and Delete routine. Each exercise is its own keyed field, so two devices editing merge.
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../ui/Pressable';
import { dayKey } from '../days/dates';
import { useRecordWriter } from '../records/useRecordWriter';
import { useRecordById, useRecords } from '../records/useRecords';
import { useTyped } from '../ui/useTyped';
import { useTasks } from '../tasks/TasksScreen';
import { StatBox } from '../areas/hubTiles';
import { Card } from '../ui/Card';
import { removeWithUndo } from '../records/removeWithUndo';
import { RemovedRow, usePendingRemove } from '../ui/PendingRemove';
import { Button, Segmented, TextField } from '../ui/controls';
import { GlassCard } from '../ui/glass';
import { MissingRecord } from '../ui/MissingRecord';
import { useTheme } from '../ui/useTheme';
import { ExerciseMedia } from './ExerciseMedia';
import { routineUse } from './fitnessStats';
import {
  editExercise,
  estimateMinutes,
  moveExercise,
  removeExercise,
  toRoutine,
  withExercise,
  type Exercise,
  type Routine,
} from './routine';
import { useSession } from './SessionProvider';
import { workoutOn } from './workoutTask';
import { PAGE_MAX } from '@/src/ui/pageWidth';
import { PageScroll } from '../ui/PageScroll';
import { shrink } from '../ui/press';
import { usePaper } from '../ui/paper';

type Nav = { onBack: () => void; onStarted: () => void };

export function RoutineScreen({ id, ...nav }: { id: string } & Nav) {
  const entry = useRecordById(id);
  if (!entry || entry.folder !== 'routines') return <MissingRecord what="routine" onBack={nav.onBack} />;
  return <RoutineForm key={id} routine={toRoutine(entry)} {...nav} />;
}

const FORMATS = [
  { value: 'sets', label: 'Sets' },
  { value: 'amrap', label: 'AMRAP' },
] as const;

function RoutineForm({ routine: r, onBack, onStarted }: { routine: Routine } & Nav) {
  const t = useTheme();
  const writer = useRecordWriter(r.id);
  const records = useRecords();
  const removals = usePendingRemove();
  const tasks = useTasks();
  const session = useSession();
  const [name, setName, nameGuard, nameBase] = useTyped(r.name);
  const use = routineUse(tasks, r.id);
  const sets = r.exercises.reduce((n, x) => n + x.sets, 0);

  const start = () => {
    if (session && !session.session) {
      const today = dayKey(new Date());
      const planned = workoutOn(tasks, today);
      session.start(r, today, planned && planned.status !== 'done' && planned.routine === r.id ? planned.id : undefined);
    }
    onStarted();
  };
  const addExercise = () =>
    void writer.change((f) => withExercise(f, { name: 'New exercise', sets: 3, reps: '10', rest: 60, note: '', media: '', pos: 0 }));
  const deleteRoutine = async () => {
    await writer.flush();
    if (await removeWithUndo('routine', () => records.remove(r.id), records.restore)) onBack(); // its past workouts stay
  };

  const paper = usePaper('content');
  return (
    <PageScroll {...paper} title={name} contentContainerStyle={[styles.content, { gap: t.space.md }]} keyboardShouldPersistTaps="handled">
      <GlassCard style={{ gap: t.space.md }}>
        <TextField
          accessibilityLabel="Routine name"
          value={name}
          onChangeText={(v) => {
            setName(v);
            if (v.trim()) writer.type('name', v.trim(), nameBase);
          }}
          onFocus={nameGuard.onFocus}
          onBlur={() => {
            nameGuard.onBlur();
            setName(name.trim() || r.name);
          }}
          style={styles.name}
        />
        <Segmented
          accessibilityLabel="Format"
          options={FORMATS}
          value={r.format}
          onChange={(v) => void writer.change((f) => ({ ...f, format: v }))}
        />
        <View testID="routine-stats" style={[styles.wrap, { gap: t.space.sm }]}>
          <StatBox value={String(r.exercises.length)} label={r.exercises.length === 1 ? 'Exercise' : 'Exercises'} />
          {r.format === 'sets' ? (
            <StatBox value={String(sets)} label="Sets" />
          ) : (
            <StatBox value={String(r.timeCap)} label="Time cap, min" />
          )}
          {r.format === 'sets' && <StatBox value={String(estimateMinutes(r.exercises))} label="Minutes, about" />}
          <StatBox value={`${use.timesDone}×`} label="Done" a11y={`Done ${use.timesDone} times`} />
          {use.bestRounds !== null && <StatBox value={String(use.bestRounds)} label="Best rounds" />}
        </View>
        <Button
          label={session?.session ? 'Open timer' : 'Start'}
          accessibilityLabel={session?.session ? 'Open workout timer' : `Start ${r.name} now`}
          disabled={r.exercises.length === 0}
          onPress={start}
          style={{ minHeight: 56 }}
        />
      </GlassCard>

      <Card title="Details">
        <View style={[styles.wrap, { gap: t.space.sm }]}>
          <Typed label="Type" field="routineType" value={r.type} writer={writer} />
          <Typed label="Length" field="length" value={r.length} writer={writer} />
          <Typed label="Difficulty" field="difficulty" value={r.difficulty} writer={writer} />
          <Typed label="Equipment" field="equipment" value={r.equipment} writer={writer} />
          {r.format === 'amrap' && <Typed label="Time cap in minutes" field="timeCap" value={String(r.timeCap)} writer={writer} numeric />}
        </View>
      </Card>

      <Card title="Exercises">
        <View style={{ gap: t.space.md }}>
          {r.exercises.map((x, i) =>
            removals.removing(x.key) ? (
              <RemovedRow key={x.key} label={x.name} onUndo={() => removals.undo(x.key)} />
            ) : (
              <ExerciseRow
                key={x.key}
                ex={x}
                first={i === 0}
                last={i === r.exercises.length - 1}
                writer={writer}
                onRemove={() => removals.remove(x.key, () => void writer.change((f) => removeExercise(f, x.key)))}
              />
            ),
          )}
          <Button variant="secondary" label="Add exercise" onPress={addExercise} />
        </View>
      </Card>

      <Card title="Past sessions">
        <View testID="routine-past" style={{ gap: t.space.xs }}>
          {use.last8.length === 0 ? (
            <Text style={[t.type.body, { color: t.mute }]}>Not done yet.</Text>
          ) : (
            use.last8.map((x) => (
              <View key={x.id} testID="past-session" style={[styles.pastRow, { borderBottomColor: t.line }]}>
                <Text style={[t.type.body, styles.nums, { color: t.ink, flex: 1 }]}>{x.completed ?? ''}</Text>
                <Text style={[t.type.body, styles.nums, { color: t.mute }]}>
                  {[x.minutes ? `${x.minutes} min` : '', typeof x.rounds === 'number' ? `${x.rounds} rounds` : '']
                    .filter(Boolean)
                    .join(', ')}
                </Text>
              </View>
            ))
          )}
        </View>
      </Card>

      <Button variant="danger" label="Delete routine" onPress={() => void deleteRoutine()} />
    </PageScroll>
  );
}

function Typed({
  label,
  field,
  value,
  writer,
  numeric,
}: {
  label: string;
  field: string;
  value: string;
  writer: ReturnType<typeof useRecordWriter>;
  numeric?: boolean;
}) {
  const t = useTheme();
  const [text, setText, guard, base] = useTyped(value);
  return (
    <View style={[styles.field, { gap: 4 }]}>
      <Text style={[t.type.small, { color: t.mute }]}>{label}</Text>
      <TextField
        accessibilityLabel={label}
        value={text}
        keyboardType={numeric ? 'number-pad' : undefined}
        onChangeText={(v) => {
          setText(v);
          writer.type(field, v.trim(), base);
        }}
        onFocus={guard.onFocus}
        onBlur={guard.onBlur}
      />
    </View>
  );
}

function ExerciseRow({
  ex,
  first,
  last,
  writer,
  onRemove,
}: {
  ex: Exercise;
  first: boolean;
  last: boolean;
  writer: ReturnType<typeof useRecordWriter>;
  onRemove: () => void;
}) {
  const t = useTheme();
  // Only the field being typed in keeps its own text; the others always show the file, so a change
  // synced from another device shows at once and is never written back over.
  type Key = 'name' | 'sets' | 'reps' | 'rest' | 'note' | 'media';
  const [editing, setEditing] = useState<{ key: Key; text: string } | null>(null);
  const shown = (key: Key) => (editing?.key === key ? editing.text : String(ex[key]));
  const num = (v: string) => Math.round(Number(v.trim().replace(',', '.')));
  const save = (key: Key, text: string) => {
    setEditing(null);
    let value: string | number;
    if (key === 'sets') value = Math.min(20, Math.max(1, num(text) || ex.sets));
    else if (key === 'rest') value = Number.isNaN(num(text)) ? ex.rest : Math.max(0, num(text));
    else if (key === 'name') value = text.trim() || ex.name;
    else value = text.trim();
    if (value === ex[key]) return; // left without a change
    void writer.change((f) => editExercise(f, ex.key, { [key]: value }));
  };
  const field = (key: Key, label: string, extra?: object) => (
    <TextField
      accessibilityLabel={`${label} of ${ex.name}`}
      placeholder={label}
      value={shown(key)}
      onFocus={() => setEditing({ key, text: String(ex[key]) })}
      onChangeText={(v) => setEditing({ key, text: v })}
      onBlur={() => editing?.key === key && save(key, editing.text)}
      {...extra}
    />
  );
  const small = (label: string, text: string, onPress: () => void, disabled = false) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [styles.small, disabled && { opacity: 0.3 }, shrink(pressed)]}
    >
      <Text style={[t.type.body, { color: t.ink }]}>{text}</Text>
    </Pressable>
  );
  return (
    <View style={[styles.exercise, { gap: t.space.sm, borderColor: t.line }]}>
      <View style={[styles.wrap, { gap: t.space.sm, alignItems: 'center' }]}>
        <View style={{ flex: 1, minWidth: 160 }}>{field('name', 'Name')}</View>
        {small(`Move ${ex.name} up`, '↑', () => void writer.change((f) => moveExercise(f, ex.key, -1)), first)}
        {small(`Move ${ex.name} down`, '↓', () => void writer.change((f) => moveExercise(f, ex.key, 1)), last)}
        {small(`Delete ${ex.name}`, '✕', onRemove)}
      </View>
      <View style={[styles.wrap, { gap: t.space.sm }]}>
        <View style={styles.num}>{field('sets', 'Sets', { keyboardType: 'number-pad' })}</View>
        <Text style={[t.type.body, { color: t.mute, alignSelf: 'center' }]}>×</Text>
        <View style={styles.reps}>{field('reps', 'Reps or time')}</View>
        <View style={styles.num}>{field('rest', 'Rest, s', { keyboardType: 'number-pad' })}</View>
      </View>
      {field('note', 'Note')}
      <View style={[styles.wrap, { gap: t.space.sm, alignItems: 'center' }]}>
        <View style={{ flex: 1, minWidth: 200 }}>
          {field('media', 'Picture or video link (https)', { autoCapitalize: 'none', keyboardType: 'url' })}
        </View>
        {!!ex.media && (
          <View style={styles.preview}>
            <ExerciseMedia url={ex.media} />
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 120, maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center' },
  name: { fontSize: 22, fontWeight: '700' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  field: { flexBasis: 160, flexGrow: 1 },
  exercise: { borderBottomWidth: StyleSheet.hairlineWidth, paddingBottom: 12 },
  small: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  num: { width: 80 },
  reps: { flexBasis: 120, flexGrow: 1 },
  preview: { width: 120 },
  pastRow: { flexDirection: 'row', alignItems: 'center', minHeight: 40, borderBottomWidth: StyleSheet.hairlineWidth },
  nums: { fontVariant: ['tabular-nums'] },
});
