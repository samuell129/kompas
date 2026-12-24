// Goals (spec 8.15; Apple redesign, 24 Dec 2026): the year's goals in sections Whole year, Q1–Q4, filtered by area, a
// line each with its progress; New goal makes one for the chosen area and this year and opens it.
import { PageHeader, facts } from '../ui/PageHeader';
import { useContext, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useAreaParam } from '../areas/useAreaParam';
import { useRecordList, useRecords } from '../records/useRecords';
import { AREAS } from '../settings/sharedSettings';
import { whenLabel } from '../tasks/TaskRow';
import { dayKey } from '../days/dates';
import { Card } from '../ui/Card';
import { ConflictBanner } from '../ui/ConflictBanner';
import { EmptyState } from '../ui/EmptyState';
import { Button, Chip, TextField } from '../ui/controls';
import { ProgressRing } from '../ui/ProgressRing';
import { useNow } from '../ui/useNow';
import { useTheme } from '../ui/useTheme';
import { goalProgress, goalsOfYear, toGoal, type Goal } from './goal';
import { PAGE_MAX } from '@/src/ui/pageWidth';
import { PageScroll } from '../ui/PageScroll';
import { tellFailed } from '../ui/notice';
import type { PageAction } from '../ui/PageHeader';
import { RoundButton, usePhoneTop } from '../ui/phoneTop';
import { OnSheetContext } from '../ui/appearance';
import { NavRow, RowGroup } from '../ui/Rows';
import { usePane } from '../ui/useWindowSize';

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
  const compact = usePane()?.kind === 'list' || phone;
  const now = useNow(60_000);
  const goals = useGoals();
  const [area, setArea] = useAreaParam(initialArea);
  const [year, setYear] = useState(now.getFullYear());
  const [adding, setAdding] = useState(false);
  const [filtering, setFiltering] = useState(false);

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

  const onSheet = useContext(OnSheetContext);
  const inTop = compact || onSheet;
  const years = (
    <>
      <RoundButton label="Previous year" icon={['chevron_left', 'chevron.left']} onPress={() => setYear(year - 1)} />
      <RoundButton label="Next year" icon={['chevron_right', 'chevron.right']} onPress={() => setYear(year + 1)} />
    </>
  );

  return (
    <PageScroll contentContainerStyle={[styles.content, { gap: t.space.md }]} keyboardShouldPersistTaps="handled">
      <PageHeader
        title={`Goals ${year}`}
        facts={facts(
          [
            [active, 'active'],
            [average, '% on average'],
            [done, 'done'],
            [overdue, 'overdue', true],
          ],
          `No goals in ${year}`,
        )}
        // Nothing here yet: the empty page below holds the one New goal button.
        action={adding || shown.length === 0 ? undefined : newGoal}
        tools={years}
        links={[
          ...(!adding && shown.length === 0 ? [{ ...newGoal, phoneOnly: true }] : []),
          {
            label: 'Filter',
            onPress: () => setFiltering(!filtering),
            phone: { in: 'top', icon: ['filter_list', 'line.3.horizontal.decrease'] },
            phoneOnly: true,
          },
        ]}
      >
        {inTop ? null : years}
      </PageHeader>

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

      {/* A filter that is on is always seen. */}
      {(!compact || filtering || !!area) && (
        <View style={styles.chips}>
          <Chip label="All" selected={!area} onPress={() => setArea(undefined)} />
          {AREAS.map((a) => (
            <Chip key={a.id} label={a.name} selected={area === a.id} onPress={() => setArea(area === a.id ? undefined : a.id)} />
          ))}
        </View>
      )}

      {shown.length === 0 && !adding && (
        <EmptyState onWall text={`No goals for ${year} yet`} action={{ label: 'New goal', onPress: () => setAdding(true) }} />
      )}
      {SECTIONS.map((s) => {
        const list = shown.filter((g) => sectionOf(g) === s.id);
        if (!list.length) return null;
        return (
          <RowGroup key={s.id} title={s.title} testID={`goals-${s.id}`}>
            {list.map((g) => (
              <GoalRow key={g.id} goal={g} now={now} onOpen={() => onOpenGoal(g.id)} />
            ))}
          </RowGroup>
        );
      })}
    </PageScroll>
  );
}

export function GoalRow({ goal: g, now, onOpen }: { goal: Goal; now: Date; onOpen: () => void }) {
  const late = g.status === 'active' && !!g.deadline && g.deadline.slice(0, 10) < dayKey(now);
  const by = g.deadline ? `By ${whenLabel(g.deadline, now)}` : null;
  const bits = [
    g.status === 'active' ? null : GOAL_STATUS_LABELS[g.status],
    late ? null : by,
    AREAS.find((a) => a.id === g.area)?.name,
    g.keyResults.length ? `${g.keyResults.filter((k) => k.done).length} of ${g.keyResults.length} key results` : null,
  ].filter(Boolean);
  return (
    <NavRow
      id={g.id}
      left={<ProgressRing percent={goalProgress(g)} size={40} stroke={4} bare />}
      title={g.name}
      subWarn={late ? by! : undefined}
      sub={bits.join(', ')}
      label={`Open ${g.name}`}
      onPress={onOpen}
    />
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
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
