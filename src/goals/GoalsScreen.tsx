// Goals (spec 8.15): the year's goals in sections Whole year, Q1–Q4, filtered by area, with each
// goal's progress; New goal makes one for the chosen area and this year and opens it.
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useAreaParam } from '../areas/useAreaParam';
import { useRecordList, useRecords } from '../records/useRecords';
import { AREAS } from '../settings/sharedSettings';
import { AreaPicture, whenLabel } from '../tasks/TaskRow';
import { Card } from '../ui/Card';
import { ConflictBanner } from '../ui/ConflictBanner';
import { Button, Chip, TextField } from '../ui/controls';
import { GlassCard } from '../ui/glass';
import { ProgressRing } from '../ui/ProgressRing';
import { useNow } from '../ui/useNow';
import { useTheme } from '../ui/useTheme';
import { goalProgress, goalsOfYear, toGoal, type Goal } from './goal';

export const GOAL_STATUS_LABELS: Record<Goal['status'], string> = { active: 'Active', done: 'Done', dropped: 'Dropped' };
const SECTIONS = [
  { id: 'year', title: 'Whole year' },
  { id: 'Q1', title: 'Q1' },
  { id: 'Q2', title: 'Q2' },
  { id: 'Q3', title: 'Q3' },
  { id: 'Q4', title: 'Q4' },
];
const sectionOf = (g: Goal) => (g.quarter ? g.quarter.slice(-2) : 'year');

export function useGoals(): Goal[] {
  const entries = useRecordList('goals');
  return useMemo(() => entries.map(toGoal), [entries]);
}

export function GoalsScreen({ initialArea, onOpenGoal }: { initialArea?: string; onOpenGoal: (id: string) => void }) {
  const t = useTheme();
  const now = useNow(60_000);
  const goals = useGoals();
  const [area, setArea] = useAreaParam(initialArea);
  const [year, setYear] = useState(now.getFullYear());
  const [adding, setAdding] = useState(false);

  const shown = goalsOfYear(goals, year, area);
  const active = shown.filter((g) => g.status === 'active').length;
  const done = shown.filter((g) => g.status === 'done').length;

  return (
    <ScrollView contentContainerStyle={[styles.content, { gap: t.space.md }]} keyboardShouldPersistTaps="handled">
      <View style={[styles.head, { gap: t.space.sm }]}>
        <Text style={[styles.sub, { color: t.onWall2, flexShrink: 1 }]}>{`${active} active · ${done} done in ${year}`}</Text>
        {!adding && <Button label="New goal" onPress={() => setAdding(true)} />}
      </View>

      <ConflictBanner />

      {adding && (
        <NewGoal
          area={area}
          year={now.getFullYear()}
          onCancel={() => setAdding(false)}
          onCreated={(id) => {
            setAdding(false);
            onOpenGoal(id);
          }}
        />
      )}

      <View style={[styles.row, { gap: t.space.sm }]}>
        <Button label="‹" accessibilityLabel="Previous year" variant="secondary" onPress={() => setYear(year - 1)} />
        <Text style={[t.type.section, { color: t.onWall }]}>{String(year)}</Text>
        <Button label="›" accessibilityLabel="Next year" variant="secondary" onPress={() => setYear(year + 1)} />
      </View>

      <View style={styles.chips}>
        <Chip label="All" selected={!area} onPress={() => setArea(undefined)} />
        {AREAS.map((a) => (
          <Chip key={a.id} label={a.name} selected={area === a.id} onPress={() => setArea(area === a.id ? undefined : a.id)} />
        ))}
      </View>

      {shown.length === 0 && <Text style={[t.type.body, { color: t.onWall2 }]}>No goals here yet</Text>}
      {SECTIONS.map((s) => {
        const list = shown.filter((g) => sectionOf(g) === s.id);
        if (!list.length) return null;
        return (
          <View key={s.id} testID={`goals-${s.id}`} style={{ gap: t.space.sm }}>
            <Text style={[t.type.small, { color: t.onWall2, fontWeight: '700' }]}>{s.title}</Text>
            {list.map((g) => (
              <GoalCard key={g.id} goal={g} now={now} onOpen={() => onOpenGoal(g.id)} />
            ))}
          </View>
        );
      })}
    </ScrollView>
  );
}

export function GoalCard({ goal: g, now, onOpen }: { goal: Goal; now: Date; onOpen: () => void }) {
  const t = useTheme();
  const bits = [g.status === 'active' ? null : GOAL_STATUS_LABELS[g.status], g.deadline ? `By ${whenLabel(g.deadline, now)}` : null].filter(
    Boolean,
  );
  if (g.keyResults.length) bits.push(`${g.keyResults.filter((k) => k.done).length}/${g.keyResults.length} key results`);
  return (
    <GlassCard>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Open ${g.name}`}
        onPress={onOpen}
        style={({ pressed }) => [styles.row, { gap: t.space.md }, pressed && { opacity: 0.6 }]}
      >
        <ProgressRing percent={goalProgress(g)} />
        <View style={styles.main}>
          <Text numberOfLines={2} style={[t.type.body, { color: t.ink, fontWeight: '600' }]}>
            {g.name}
          </Text>
          {bits.length > 0 && (
            <Text numberOfLines={1} style={[t.type.small, { color: t.mute }]}>
              {bits.join(' · ')}
            </Text>
          )}
        </View>
        <AreaPicture area={g.area} size={22} />
      </Pressable>
    </GlassCard>
  );
}

/** A name and an area; makes goals/<slug>.md for this year and hands back its id. */
export function NewGoal({
  area: start,
  year,
  onCancel,
  onCreated,
}: {
  area?: string;
  year: number;
  onCancel: () => void;
  onCreated: (id: string) => void;
}) {
  const t = useTheme();
  const records = useRecords();
  const [name, setName] = useState('');
  const [area, setArea] = useState<string | undefined>(start);
  const [saving, setSaving] = useState(false);

  const create = async () => {
    const clean = name.trim();
    if (!clean || saving) return;
    setSaving(true);
    try {
      onCreated(await records.create('goals', 'goal', clean, { name: clean, area, year, status: 'active' }));
    } catch (e) {
      console.warn('Creating the goal failed', e);
      setSaving(false);
    }
  };

  return (
    <Card title="New goal">
      <View style={{ gap: t.space.sm }}>
        <TextField
          accessibilityLabel="Goal name"
          placeholder="Name"
          value={name}
          onChangeText={setName}
          onSubmitEditing={create}
          autoFocus
        />
        <View style={styles.chips}>
          {AREAS.map((a) => (
            <Chip
              key={a.id}
              label={a.name}
              accessibilityLabel={`${a.name} area`}
              selected={area === a.id}
              onPress={() => setArea(area === a.id ? undefined : a.id)}
            />
          ))}
        </View>
        <View style={[styles.chips, { gap: t.space.sm }]}>
          <Button label="Create" accessibilityLabel="Create goal" disabled={!name.trim() || saving} onPress={create} />
          <Button label="Cancel" variant="secondary" onPress={onCancel} />
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 120, maxWidth: 900, width: '100%', alignSelf: 'center' },
  sub: { fontSize: 15, fontWeight: '600' },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' },
  row: { flexDirection: 'row', alignItems: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  main: { flex: 1, gap: 2, minWidth: 0 },
});
