// The Remind line of a task, and the strip on a task opened from its reminder (owner's pick 31 Dec 2026).
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { addDays, dayKey } from '../days/dates';
import type { RecordFields } from '../records/records';
import { useSharedSettings } from '../settings/useSharedSettings';
import { timeOf, whenLabel, type Task } from '../tasks/task';
import { Button, Chip } from '../ui/controls';
import { DateTimeField } from '../ui/DateTimeField';
import { FieldRow } from '../ui/FieldRow';
import { GlassCard } from '../ui/glass';
import { useTheme } from '../ui/useTheme';
import { DATED, ownTime, remindDate, remindLabel, remindRule, stamp, TIMED } from './plan';
import { usePcRemindersOn } from './pcReminders';
import { useNotSet } from './useNotSet';

type Change = (fn: (f: RecordFields) => RecordFields) => void;

export function RemindRow({ task, now, onChange }: { task: Task; now: Date; onChange: Change }) {
  const t = useTheme();
  const { reminders, reminderDevices } = useSharedSettings();
  const pcOn = usePcRemindersOn();
  const late = useNotSet(task.id);
  const [picking, setPicking] = useState(false);
  const date = remindDate(task);
  const timed = !!date && !!timeOf(date);
  const set = ownTime(task, now);
  const own = picking || set;
  const rule = own ? 'own' : remindRule(task, reminders);
  const put = (remind: string, remindAt?: string) => onChange((f) => ({ ...f, remind, remindAt }));
  if (!reminderDevices.length && !pcOn)
    return (
      <FieldRow label="Remind" value="Off">
        <Text style={[t.type.small, { color: t.mute }]}>Reminders are not turned on yet. Turn them on in Settings, Reminders.</Text>
      </FieldRow>
    );
  return (
    <FieldRow label="Remind" value={remindLabel(task, reminders, now)}>
      <View style={styles.chips}>
        {[
          { value: 'off', label: !timed && reminders.morning ? 'Only the morning message' : 'No reminder' },
          ...(timed ? TIMED : DATED),
        ].map((o) => (
          <Chip
            key={o.value}
            label={o.label}
            selected={rule === o.value}
            onPress={() => {
              setPicking(false);
              put(o.value);
            }}
          />
        ))}
        <Chip label="Pick a time" selected={own} onPress={() => setPicking(true)} />
      </View>
      {own && (
        <DateTimeField
          label="Reminder"
          value={set ? task.remindAt : undefined}
          onChange={(v) => {
            // One that was put off keeps its rule for the next time.
            if (set && task.remind !== 'own') onChange((f) => ({ ...f, remindAt: v }));
            else put(v ? 'own' : 'off', v);
          }}
        />
      )}
      {late > 0 && (
        <Text style={[t.type.small, { color: t.danger }]}>Not set yet: this device is offline. It will be set when it is online.</Text>
      )}
    </FieldRow>
  );
}

/** `from`: the time of the reminder that was tapped. Putting it off moves only the reminder, not the plan. */
export function ReminderStrip({ from, now, onDone, onChange }: { from: string; now: Date; onDone: () => void; onChange: Change }) {
  const t = useTheme();
  const [moved, setMoved] = useState<string | null>(null);
  const move = (to: string) => {
    onChange((f) => ({ ...f, remindAt: to }));
    setMoved(to);
  };
  return (
    <GlassCard style={styles.strip}>
      <Text accessibilityLiveRegion="polite" style={[t.type.body, { color: t.ink }]}>
        {moved ? `It rings again: ${whenLabel(moved, now)}` : `Reminder from ${from}`}
      </Text>
      <View style={styles.buttons}>
        <Button label="Done" onPress={onDone} style={styles.button} />
        <Button label="In 1 hour" variant="secondary" onPress={() => move(stamp(Date.now() + 3_600_000))} style={styles.button} />
        <Button label="Tomorrow" variant="secondary" onPress={() => move(`${addDays(dayKey(now), 1)} ${from}`)} style={styles.button} />
      </View>
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  strip: { paddingHorizontal: 16, paddingVertical: 14, gap: 12 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  button: { flexGrow: 1 },
});
