// Sbor's parts (spec 8.14, owner's draft stage6-worship-sbor.png): a Školka lesson's timed plan as a
// coloured bar of minutes and an editable list of steps, and a KD event's teams. Both are lists of
// small rows kept in one field; typed text saves after a short pause.
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../ui/Pressable';
import { useRecords } from '../records/useRecords';
import { Button, TextField } from '../ui/controls';
import { GlassCard } from '../ui/glass';
import { useTheme } from '../ui/useTheme';
import { EXTRAS, type ExtraProps } from './godExtras';
import { GOD_FOLDERS, minutesOf, planTotal, toKdEvent, toLesson, type PlanStep } from './godModel';
import { Empty } from './godUi';
import { shrink } from '../ui/press';
import { SECTION_HEADING } from '../ui/heading';
import { underWhite } from '../ui/readable';

export const PLAN_COLORS = ['#34c759', '#ff9500', '#5856d6', '#30b0c7', '#af52de', '#8e8e93'];
const partColor = (i: number) => PLAN_COLORS[i % PLAN_COLORS.length];

/** The plan as one bar, each step as wide as its minutes. */
export function PlanBar({ plan, small }: { plan: PlanStep[]; small?: boolean }) {
  if (!plan.length) return null;
  const label = `Plan, ${planTotal(plan)}: ${plan.map((s) => (s.minutes ? `${s.step} ${s.minutes} min` : s.step)).join(', ')}`;
  return (
    <View accessible accessibilityLabel={label} style={[styles.bar, { height: small ? 8 : 26 }]}>
      {plan.map((s, i) => (
        <View
          key={i}
          style={[
            styles.barPart,
            { flex: Math.max(1, minutesOf(s.minutes)[1]), backgroundColor: small ? partColor(i) : underWhite(partColor(i)) },
          ]}
        >
          {!small && (
            <Text numberOfLines={1} style={styles.barText}>
              {s.minutes ? `${s.step} ${s.minutes}′` : s.step}
            </Text>
          )}
        </View>
      ))}
    </View>
  );
}

type Column = { key: string; label: (n: number) => string; placeholder: string; width?: number };

/** Rows kept in one field (a lesson's plan, a KD's teams): edit, add, move, remove. */
function RowsEditor({
  id,
  field,
  rows,
  columns,
  title,
  noun,
  newRow,
  empty,
}: {
  id: string;
  field: string;
  rows: Record<string, string | undefined>[];
  columns: Column[];
  title: string;
  noun: string;
  newRow: Record<string, string>;
  empty: string;
}) {
  const t = useTheme();
  const records = useRecords();
  const [typed, setTyped] = useState<Record<string, string>>({});
  const pending = useRef<Record<string, string | undefined>[] | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const save = (list: Record<string, string | undefined>[]) =>
    records.update(id, (f) => ({ ...f, [field]: list.map((x) => Object.fromEntries(Object.entries(x).filter(([, v]) => v))) }));
  const flush = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (pending.current) void save(pending.current);
    pending.current = null;
  };
  useEffect(() => () => flush(), []); // eslint-disable-line react-hooks/exhaustive-deps

  const change = (next: Record<string, string | undefined>[]) => {
    flush();
    setTyped({});
    void save(next);
  };
  const type = (i: number, key: string, v: string) => {
    setTyped((x) => ({ ...x, [`${i}-${key}`]: v }));
    pending.current = (pending.current ?? rows).map((r, j) => (j === i ? { ...r, [key]: v.trim() } : r));
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, 400);
  };
  const move = (i: number, d: -1 | 1) => {
    const next = [...rows];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    change(next);
  };

  return (
    <GlassCard style={{ gap: t.space.sm }}>
      <View style={styles.head}>
        <Text {...SECTION_HEADING} style={[t.type.section, { color: t.ink, flex: 1 }]}>
          {title}
        </Text>
        <Button label={`Add a ${noun}`} variant="secondary" onPress={() => change([...rows, newRow])} />
      </View>
      {rows.map((r, i) => (
        <View key={i} style={[styles.row, { borderTopColor: t.line }]}>
          {columns.map((c) => (
            <TextField
              key={c.key}
              accessibilityLabel={c.label(i + 1)}
              placeholder={c.placeholder}
              value={typed[`${i}-${c.key}`] ?? r[c.key] ?? ''}
              onChangeText={(v) => type(i, c.key, v)}
              containerStyle={c.width ? { width: c.width } : { flex: 1, minWidth: 140 }}
            />
          ))}
          <Small label={`Move ${noun} ${i + 1} up`} text="↑" disabled={i === 0} onPress={() => move(i, -1)} />
          <Small label={`Move ${noun} ${i + 1} down`} text="↓" disabled={i === rows.length - 1} onPress={() => move(i, 1)} />
          <Small label={`Remove ${noun} ${i + 1}`} text="✕" onPress={() => change(rows.filter((_, j) => j !== i))} />
        </View>
      ))}
      {!rows.length && <Empty text={empty} />}
    </GlassCard>
  );
}

function Small({ label, text, onPress, disabled }: { label: string; text: string; onPress: () => void; disabled?: boolean }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [
        styles.small,
        { borderColor: t.line, backgroundColor: t.glass2 },
        disabled && { opacity: 0.35 },
        shrink(pressed),
      ]}
    >
      <Text style={{ color: t.ink, fontSize: 15, fontWeight: '600' }}>{text}</Text>
    </Pressable>
  );
}

function LessonExtra({ entry }: ExtraProps) {
  const t = useTheme();
  const lesson = toLesson(entry);
  return (
    <>
      {lesson.plan.length > 0 && (
        <GlassCard style={{ gap: t.space.sm }}>
          <Text style={[t.type.small, { color: t.mute }]}>{`Plan, ${planTotal(lesson.plan)}`}</Text>
          <PlanBar plan={lesson.plan} />
        </GlassCard>
      )}
      <RowsEditor
        id={lesson.id}
        field="plan"
        rows={lesson.plan}
        title="Plan"
        noun="step"
        newRow={{ step: 'New step' }}
        empty="No steps yet. Add the parts of the lesson with their minutes."
        columns={[
          { key: 'step', label: (n) => `Step ${n}`, placeholder: 'Story' },
          { key: 'minutes', label: (n) => `Minutes for step ${n}`, placeholder: '10 or 10-15', width: 110 },
        ]}
      />
    </>
  );
}

function KdExtra({ entry }: ExtraProps) {
  const kd = toKdEvent(entry);
  return (
    <RowsEditor
      id={kd.id}
      field="teams"
      rows={kd.teams}
      title="Teams"
      noun="team"
      newRow={{ team: 'New team' }}
      empty="No teams yet."
      columns={[
        { key: 'team', label: (n) => `Team ${n}`, placeholder: 'Lvi', width: 130 },
        { key: 'who', label: (n) => `Who for team ${n}`, placeholder: 'Peter, Jane' },
        { key: 'notes', label: (n) => `Notes for team ${n}`, placeholder: 'Notes' },
      ]}
    />
  );
}

EXTRAS[GOD_FOLDERS.lessons] = LessonExtra;
EXTRAS[GOD_FOLDERS.kd] = KdExtra;

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', borderRadius: 8, overflow: 'hidden' },
  barPart: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  barText: { color: '#ffffff', fontSize: 11, fontWeight: '700' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingVertical: 8,
  },
  small: { width: 34, height: 34, borderRadius: 17, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
});
