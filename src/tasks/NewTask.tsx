// The New task dialog (spec 8.5), opened from every "+" in the app through useNewTask():
// title, linked record, project, area, priority, planned, due (date + time) and duration.
// A prefill (from the Inbox, a project, a day) fills what is already known.
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Modal } from '../ui/Modal';
import { RecordPicker } from '../records/RecordPicker';
import { useRecords } from '../records/useRecords';
import { AREAS } from '../settings/sharedSettings';
import { Button, Chip, Segmented, TextField } from '../ui/controls';
import { DateTimeField } from '../ui/DateTimeField';
import { GlassCard } from '../ui/glass';
import { useTheme } from '../ui/useTheme';
import { dayKey } from '../days/dates';
import { firstDate, parseRepeat } from '../days/repeat';
import { followDate, RepeatField, type RepeatValue } from './RepeatField';
import { DURATIONS, durationLabel, type Priority } from './task';
import { useGrowIn } from '../ui/motion';
import { SECTION_HEADING } from '../ui/heading';
import { useReturnFocus } from '../ui/useReturnFocus';

export interface NewTaskPrefill {
  title?: string;
  body?: string;
  area?: string;
  project?: string;
  linked?: string;
  source?: string;
  planned?: string;
  due?: string;
  priority?: Priority;
}

type Open = (prefill?: NewTaskPrefill, onCreated?: (id: string) => void) => void;

const NewTaskContext = createContext<Open | null>(null);

/** Opens the New task dialog; `onCreated` gets the new task's id. */
export function useNewTask(): Open {
  const open = useContext(NewTaskContext);
  if (!open) throw new Error('NewTaskProvider is missing');
  return open;
}

const PRIORITIES = [
  { value: 'high', label: 'High' },
  { value: 'normal', label: 'Normal' },
  { value: 'low', label: 'Low' },
] as const;

function Field({ label, children }: { label: string; children: ReactNode }) {
  const t = useTheme();
  return (
    <View style={{ gap: 4 }}>
      <Text style={[t.type.small, { color: t.mute, fontWeight: '600' }]}>{label}</Text>
      {children}
    </View>
  );
}

function Dialog({ prefill, onClose, onCreated }: { prefill: NewTaskPrefill; onClose: () => void; onCreated?: (id: string) => void }) {
  const t = useTheme();
  const grow = useGrowIn();
  useReturnFocus();
  const records = useRecords();
  const [title, setTitle] = useState(prefill.title ?? '');
  const [linked, setLinked] = useState(prefill.linked);
  const [project, setProject] = useState(prefill.project);
  const [area, setArea] = useState(prefill.area);
  const [priority, setPriority] = useState<Priority>(prefill.priority ?? 'normal');
  const [planned, setPlanned] = useState(prefill.planned);
  const [due, setDue] = useState(prefill.due);
  const [repeats, setRepeats] = useState<RepeatValue>({});
  const [duration, setDuration] = useState<number | undefined>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const name = title.trim();

  const today = dayKey(new Date());
  const date = due ?? planned;
  /** A weekly or monthly rule goes with the date it was made from. */
  const follow = (after: string | undefined) => setRepeats((r) => ({ ...r, repeat: followDate(r.repeat, date, after) }));

  const create = async () => {
    if (!name || saving) return;
    setSaving(true);
    const rule = parseRepeat(repeats.repeat);
    const starts = rule && !date ? firstDate(rule, today) : due; // a repeating task needs a date to go on from
    try {
      const id = await records.create(
        'tasks',
        'task',
        name,
        {
          title: name,
          status: 'open',
          priority,
          area,
          project,
          linked,
          planned,
          due: starts,
          duration,
          ...repeats,
          source: prefill.source,
        },
        prefill.body ?? '',
      );
      onClose();
      onCreated?.(id);
    } catch (e) {
      setSaving(false);
      setError(`Not saved: ${String((e as Error)?.message ?? e)}`);
    }
  };

  return (
    <Modal transparent animationType="fade" visible onRequestClose={onClose}>
      <View style={[styles.backdrop, { backgroundColor: 'rgba(0,0,0,0.35)' }]}>
        <GlassCard style={[styles.sheet, grow]}>
          <ScrollView contentContainerStyle={{ gap: t.space.md }} keyboardShouldPersistTaps="handled">
            <Text {...SECTION_HEADING} style={[t.type.section, { color: t.ink }]}>
              New task
            </Text>
            <TextField accessibilityLabel="Title" placeholder="What needs doing?" value={title} onChangeText={setTitle} autoFocus />
            <Field label="Linked record">
              <RecordPicker label="Linked" value={linked} onChange={setLinked} folders={['notes', 'inbox', 'tasks', 'projects']} />
            </Field>
            <Field label="Project">
              <RecordPicker label="Project" value={project} onChange={setProject} folders={['projects']} />
            </Field>
            <Field label="Area">
              <View style={styles.chips}>
                {AREAS.map((a) => (
                  <Chip key={a.id} label={a.name} selected={area === a.id} onPress={() => setArea(area === a.id ? undefined : a.id)} />
                ))}
              </View>
            </Field>
            <Field label="Priority">
              <Segmented size="small" accessibilityLabel="Priority" options={PRIORITIES} value={priority} onChange={setPriority} />
            </Field>
            <Field label="Planned">
              <DateTimeField
                label="Planned"
                value={planned}
                onChange={(v) => {
                  setPlanned(v);
                  follow(due ?? v);
                }}
              />
            </Field>
            <Field label="Due">
              <DateTimeField
                label="Due"
                value={due}
                onChange={(v) => {
                  setDue(v);
                  follow(v ?? planned);
                }}
              />
            </Field>
            <Field label="Repeats">
              <RepeatField value={repeats} date={date?.slice(0, 10) ?? today} onChange={setRepeats} />
            </Field>
            <Field label="Duration">
              <View style={styles.chips}>
                {DURATIONS.map((m) => (
                  <Chip
                    key={m}
                    label={durationLabel(m)}
                    selected={duration === m}
                    onPress={() => setDuration(duration === m ? undefined : m)}
                  />
                ))}
              </View>
            </Field>
            {error && <Text style={[t.type.small, { color: t.danger }]}>{error}</Text>}
            <View style={styles.buttons}>
              <Button label="Cancel" variant="secondary" onPress={onClose} />
              <Button label="Create" disabled={!name || saving} onPress={() => void create()} />
            </View>
          </ScrollView>
        </GlassCard>
      </View>
    </Modal>
  );
}

export function NewTaskProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ prefill: NewTaskPrefill; onCreated?: (id: string) => void } | null>(null);
  const open = useCallback<Open>((prefill, onCreated) => setState({ prefill: prefill ?? {}, onCreated }), []);
  const value = useMemo(() => open, [open]);
  return (
    <NewTaskContext.Provider value={value}>
      {children}
      {state && <Dialog prefill={state.prefill} onCreated={state.onCreated} onClose={() => setState(null)} />}
    </NewTaskContext.Provider>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16 },
  sheet: { width: '100%', maxWidth: 560, maxHeight: '92%', padding: 18 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  buttons: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
});
