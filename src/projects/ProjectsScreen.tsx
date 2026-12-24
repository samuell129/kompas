// Projects (spec 8.6; Apple redesign, 24 Dec 2026): the header line, New project, area and status filters, and a line
// per project with its progress ring, what is late, its deadline and its tasks.
import { PageHeader, facts } from '../ui/PageHeader';
import { useAreaParam } from '../areas/useAreaParam';
import { useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { usePane } from '../ui/useWindowSize';
import { RowGroup } from '../ui/Rows';
import { ProjectRow } from './ProjectRow';
import { dayKey } from '../days/dates';
import { useRecordList, useRecords } from '../records/useRecords';
import { AREAS } from '../settings/sharedSettings';
import { useTasks } from '../tasks/TasksScreen';
import { isOverdue } from '../tasks/task';
import { Card } from '../ui/Card';
import { ConflictBanner } from '../ui/ConflictBanner';
import { Button, Chip, TextField } from '../ui/controls';
import { FilterChip } from '../ui/FilterChip';
import { useNow } from '../ui/useNow';
import { useTheme } from '../ui/useTheme';
import { toProject, type Project } from './project';
import { EmptyState } from '../ui/EmptyState';
import { PAGE_MAX } from '@/src/ui/pageWidth';
import { PageScroll } from '../ui/PageScroll';
import { tellFailed } from '../ui/notice';
import { FilterStrip } from '../ui/FilterStrip';
import { usePhoneTop } from '../ui/phoneTop';

type StatusFilter = 'active' | 'done' | 'all';
const STATUS_FILTERS = [
  { value: 'active', label: 'Active' },
  { value: 'done', label: 'Done' },
  { value: 'all', label: 'All' },
] as const;
export const STATUS_LABELS: Record<Project['status'], string> = { active: 'Active', 'on hold': 'On hold', done: 'Done' };

export function useProjects(): Project[] {
  const entries = useRecordList('projects');
  return useMemo(() => entries.map(toProject), [entries]);
}

type Nav = { onOpenProject: (id: string) => void; initialArea?: string };

export function ProjectsScreen({ onOpenProject, initialArea }: Nav) {
  const t = useTheme();
  const phone = usePhoneTop() !== null;
  const column = usePane()?.kind === 'list';
  /** The filters open from their button. */
  const compact = phone || column;
  const now = useNow(60_000);
  const projects = useProjects();
  const tasks = useTasks();
  const [area, setArea] = useAreaParam(initialArea);
  const [status, setStatus] = useState<StatusFilter>('active');
  const [adding, setAdding] = useState(false);
  const [filtering, setFiltering] = useState(false);

  // Header: open projects (active or on hold) and their late tasks.
  const live = new Set(projects.filter((p) => p.status !== 'done').map((p) => p.id));
  const active = projects.filter((p) => p.status === 'active').length;
  const overdue = tasks.filter((x) => x.status !== 'done' && x.project && live.has(x.project) && isOverdue(x, now)).length;

  // "Active" shows everything not done, so a project on hold is not lost from view.
  const shown = projects
    .filter((p) => (status === 'all' ? true : status === 'done' ? p.status === 'done' : p.status !== 'done'))
    .filter((p) => !area || p.area === area)
    .sort((a, b) => a.name.localeCompare(b.name));
  // A filter that is on is always seen: the row stays while it holds one.
  const filters = !compact || filtering || !!area || status !== 'active';

  return (
    <PageScroll contentContainerStyle={[styles.content, { gap: t.space.md }]} keyboardShouldPersistTaps="handled">
      <PageHeader
        title="Projects"
        facts={facts(
          [
            [active, 'active'],
            [overdue, ['overdue task', 'overdue tasks'], true],
          ],
          'No active projects',
        )}
        action={
          adding
            ? undefined
            : { label: 'New project', onPress: () => setAdding(true), phone: { in: 'new', name: 'Project', icon: ['folder', 'folder'] } }
        }
        links={[
          {
            label: 'Filter',
            onPress: () => setFiltering(!filtering),
            phone: { in: 'top', icon: ['filter_list', 'line.3.horizontal.decrease'] },
            phoneOnly: true,
          },
        ]}
      />

      <ConflictBanner />

      {adding && (
        <NewProject
          today={dayKey(now)}
          area={area}
          onCancel={() => setAdding(false)}
          onCreated={(id) => {
            setAdding(false);
            onOpenProject(id);
          }}
        />
      )}

      {filters && (
        <Filters strip={compact} chosen={`${area} ${status}`}>
          <FilterChip label="All areas" selected={!area} onPress={() => setArea(undefined)} />
          {AREAS.map((a) => (
            <FilterChip key={a.id} label={a.name} selected={area === a.id} onPress={() => setArea(area === a.id ? undefined : a.id)} />
          ))}
          <View style={[styles.divider, { backgroundColor: t.line }]} />
          <View accessibilityRole="radiogroup" accessibilityLabel="Show" style={[styles.chips, compact && styles.oneLine]}>
            {STATUS_FILTERS.map((f) => (
              <FilterChip key={f.value} role="radio" label={f.label} selected={status === f.value} onPress={() => setStatus(f.value)} />
            ))}
          </View>
        </Filters>
      )}

      {shown.length === 0 && !adding && (
        <EmptyState
          onWall
          text={projects.length ? 'No projects here' : 'No projects yet'}
          action={projects.length ? undefined : { label: 'Add a project', onPress: () => setAdding(true) }}
        />
      )}
      {shown.length > 0 && (
        <RowGroup testID="projects">
          {shown.map((p) => (
            <ProjectRow key={p.id} project={p} tasks={tasks} now={now} onOpen={onOpenProject} />
          ))}
        </RowGroup>
      )}
    </PageScroll>
  );
}

/** On a phone page one row that swipes, else rows that wrap. */
function Filters({ strip, chosen, children }: { strip: boolean; chosen: string; children: ReactNode }) {
  return strip ? <FilterStrip chosen={chosen}>{children}</FilterStrip> : <View style={styles.chips}>{children}</View>;
}

export function NewProject({
  today,
  area: start,
  onCancel,
  onCreated,
}: {
  today: string;
  area?: string;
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
      const id = await records.create('projects', 'project', clean, { name: clean, status: 'active', area, start: today });
      onCreated(id);
    } catch (e) {
      tellFailed('Project not created', e);
      setSaving(false);
    }
  };

  return (
    <Card title="New project">
      <View style={{ gap: t.space.sm }}>
        <TextField
          accessibilityLabel="Project name"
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
          <Button label="Create" accessibilityLabel="Create project" disabled={!name.trim() || saving} onPress={create} />
          <Button label="Cancel" variant="secondary" onPress={onCancel} />
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  oneLine: { flexWrap: 'nowrap' },
  content: { padding: 16, paddingBottom: 120, maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' },
  divider: { width: StyleSheet.hairlineWidth * 2, height: 24, marginHorizontal: 4 },
});
