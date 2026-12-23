// Goals (spec 8.15): the year's goals in sections Whole year, Q1–Q4, filtered by area, with each
// goal's progress; New goal makes one for the chosen area and this year and opens it.
import { PageHeader, facts } from '../ui/PageHeader';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAreaParam } from '../areas/useAreaParam';
import { useRecordList, useRecords } from '../records/useRecords';
import { AREAS } from '../settings/sharedSettings';
import { AreaPicture, whenLabel } from '../tasks/TaskRow';
import { Stat } from '../areas/hubTiles';
import { dayKey } from '../days/dates';
import { ArrowButton } from '../ui/ArrowButton';
import { Card } from '../ui/Card';
import { CardGrid, Span } from '../ui/CardGrid';
import { ConflictBanner } from '../ui/ConflictBanner';
import { EmptyState } from '../ui/EmptyState';
import { Button, Chip, TextField } from '../ui/controls';
import { GlassCard } from '../ui/glass';
import { ProgressRing } from '../ui/ProgressRing';
import { useNow } from '../ui/useNow';
import { useTheme } from '../ui/useTheme';
import { goalProgress, goalsOfYear, toGoal, type Goal } from './goal';
import { PAGE_MAX } from '@/src/ui/pageWidth';
import { PageScroll } from '../ui/PageScroll';
import { tellFailed } from '../ui/notice';
import { shrink } from '../ui/press';
import { SECTION_HEADING } from '../ui/heading';
import type { PageAction } from '../ui/PageHeader';
import { usePhoneTop } from '../ui/phoneTop';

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
  const phone = usePhoneTop() !== null;
  const now = useNow(60_000);
  const goals = useGoals();
  const [area, setArea] = useAreaParam(initialArea);
  const [year, setYear] = useState(now.getFullYear());
  const [adding, setAdding] = useState(false);

  const shown = goalsOfYear(goals, year, area);
  const active = shown.filter((g) => g.status === 'active').length;
  const done = shown.filter((g) => g.status === 'done').length;
  const activeGoals = shown.filter((g) => g.status === 'active');
  const average = activeGoals.length ? Math.round(activeGoals.reduce((sum, g) => sum + goalProgress(g), 0) / activeGoals.length) : 0;
  const overdue = activeGoals.filter((g) => !!g.deadline && g.deadline.slice(0, 10) < dayKey(now)).length;

  const newGoal: PageAction = {
    label: 'New goal',
    onPress: () => setAdding(true),
    phone: { in: 'new', name: 'Goal', icon: ['target', 'target'] },
  };

  const years = (
    <View style={[styles.row, { gap: t.space.sm }]}>
      <ArrowButton dir="left" label="Previous year" size={phone ? 44 : 36} onPress={() => setYear(year - 1)} />
      <Text {...(phone ? {} : SECTION_HEADING)} style={[t.type.section, { color: t.onWall }]}>
        {String(year)}
      </Text>
      <ArrowButton dir="right" label="Next year" size={phone ? 44 : 36} onPress={() => setYear(year + 1)} />
    </View>
  );

  return (
    <PageScroll contentContainerStyle={[styles.content, { gap: t.space.md }]} keyboardShouldPersistTaps="handled">
      <PageHeader
        picture="GOALS.webp"
        title="Goals"
        facts={facts(
          [
            [active, 'active'],
            [done, `done in ${year}`],
          ],
          `No goals in ${year}`,
        )}
        // Nothing here yet: the empty page below holds the one New goal button.
        action={adding || shown.length === 0 ? undefined : newGoal}
        tools={years}
        links={!adding && shown.length === 0 ? [{ ...newGoal, phoneOnly: true }] : undefined}
      />

      <ConflictBanner />

      {adding && (
        <NewGoal
          area={area}
          year={year}
          onCancel={() => setAdding(false)}
          onCreated={(id) => {
            setAdding(false);
            onOpenGoal(id);
          }}
        />
      )}

      {!phone && years}

      <View style={styles.chips}>
        <Chip label="All" selected={!area} onPress={() => setArea(undefined)} />
        {AREAS.map((a) => (
          <Chip key={a.id} label={a.name} selected={area === a.id} onPress={() => setArea(area === a.id ? undefined : a.id)} />
        ))}
      </View>

      <CardGrid>
        {shown.length > 0 && (
          <Span>
            <Card title={String(year)}>
              <View testID="goals-summary" style={[styles.row, { gap: t.space.lg }]}>
                <ProgressRing percent={average} size={96} stroke={10} />
                <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: t.space.sm }}>
                  {[
                    [active, 'active'],
                    [done, 'achieved'],
                    [overdue, 'overdue'],
                  ].map(([n, label]) => (
                    <View key={label} style={{ flexGrow: 1, flexBasis: 64 }}>
                      <Stat value={String(n)} label={String(label)} />
                    </View>
                  ))}
                </View>
              </View>
            </Card>
          </Span>
        )}
        {shown.length === 0 && !adding && (
          <Span>
            <EmptyState onWall text={`No goals for ${year} yet`} action={{ label: 'New goal', onPress: () => setAdding(true) }} />
          </Span>
        )}
        {SECTIONS.map((s) => {
          const list = shown.filter((g) => sectionOf(g) === s.id);
          if (!list.length) return null;
          return (
            <Span key={s.id} s={6}>
              <Card title={s.title} right={<Text style={[t.type.small, { color: t.mute }]}>{String(list.length)}</Text>}>
                <View testID={`goals-${s.id}`} style={{ gap: t.space.sm }}>
                  {list.map((g) => (
                    <GoalCard key={g.id} goal={g} now={now} onOpen={() => onOpenGoal(g.id)} />
                  ))}
                </View>
              </Card>
            </Span>
          );
        })}
      </CardGrid>
    </PageScroll>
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
        style={({ pressed }) => [styles.row, { gap: t.space.md }, shrink(pressed)]}
      >
        <ProgressRing percent={goalProgress(g)} />
        <View style={styles.main}>
          <Text numberOfLines={2} style={[t.type.body, { color: t.ink, fontWeight: '600' }]}>
            {g.name}
          </Text>
          {bits.length > 0 && (
            <Text numberOfLines={1} style={[t.type.small, { color: t.mute }]}>
              {bits.join(', ')}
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
      tellFailed('Goal not created', e);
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
  content: { padding: 16, paddingBottom: 120, maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center' },
  sub: { fontSize: 15, fontWeight: '600' },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' },
  row: { flexDirection: 'row', alignItems: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  main: { flex: 1, gap: 2, minWidth: 0 },
});
