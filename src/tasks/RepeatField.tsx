// "Repeats" of a task (stage 13): never, every day, week or month, or a rule of your own; for weeks the
// weekdays, and whether the next one counts from the date it had or from the day it was done.
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { formatRepeat, parseRepeat, repeatFor, REPEAT_MAX, type Repeat, type RepeatUnit } from '../days/repeat';
import { Chip, Segmented, TextField } from '../ui/controls';
import { useTheme } from '../ui/useTheme';

const PLAIN: { unit: RepeatUnit; label: string }[] = [
  { unit: 'day', label: 'Every day' },
  { unit: 'week', label: 'Every week' },
  { unit: 'month', label: 'Every month' },
];
const UNITS = [
  { value: 'day', label: 'Days' },
  { value: 'week', label: 'Weeks' },
  { value: 'month', label: 'Months' },
  { value: 'year', label: 'Years' },
] as const;
const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export interface RepeatValue {
  repeat?: string;
  repeatFrom?: string;
}

/** The rule after its date changed: a rule that only followed the old date follows the new one. */
export function followDate(repeat: string | undefined, before: string | undefined, after: string | undefined): string | undefined {
  const r = parseRepeat(repeat);
  if (!r || !after) return repeat;
  const old = before ? repeatFor(r.unit, r.every, before.slice(0, 10)) : undefined;
  const fits = r.unit === 'month' || r.unit === 'year' || (old && formatRepeat(old) === formatRepeat(r));
  return fits ? formatRepeat(repeatFor(r.unit, r.every, after.slice(0, 10))) : repeat;
}

/** `date`: the day the task has, or today; a new rule starts from it. */
export function RepeatField({ value, date, onChange }: { value: RepeatValue; date: string; onChange: (v: RepeatValue) => void }) {
  const t = useTheme();
  const rule = parseRepeat(value.repeat);
  const [own, setOwn] = useState(!!rule && (rule.every > 1 || rule.unit === 'year'));
  const custom = !!rule && (own || rule.every > 1 || rule.unit === 'year');
  const [count, setCount] = useState<string | null>(null); // what is being typed, also while it is empty
  const fromDone = value.repeatFrom === 'done';
  const put = (r: Repeat) => onChange({ repeat: formatRepeat(r), repeatFrom: value.repeatFrom });
  const small = [t.type.small, { color: t.mute }];

  const choose = (unit: RepeatUnit) => {
    setOwn(false);
    setCount(null);
    put(repeatFor(unit, 1, date));
  };
  const toggle = (day: number) => {
    if (!rule) return;
    const days = rule.days ?? [];
    const next = days.includes(day) ? days.filter((d) => d !== day) : [...days, day].sort((a, b) => a - b);
    if (next.length) put({ ...rule, days: next }); // the last one stays: a week without a day has no date
  };

  return (
    <View style={{ gap: 8 }}>
      <View style={styles.chips} role="radiogroup" accessibilityLabel="Repeats">
        <Chip
          label="Never"
          accessibilityLabel="Repeats never"
          selected={!rule}
          onPress={() => {
            setOwn(false);
            onChange({});
          }}
        />
        {PLAIN.map((p) => (
          <Chip key={p.unit} label={p.label} selected={!!rule && !custom && rule.unit === p.unit} onPress={() => choose(p.unit)} />
        ))}
        <Chip
          label="Custom"
          selected={custom}
          onPress={() => {
            setOwn(true);
            if (!custom) put(rule ? { ...rule, every: 2 } : repeatFor('week', 2, date));
          }}
        />
      </View>
      {rule && custom && (
        <View style={styles.custom}>
          <Text style={small}>Every</Text>
          <View style={{ width: 64 }}>
            <TextField
              accessibilityLabel="Repeat every how many"
              inputMode="numeric"
              maxLength={3}
              value={count ?? String(rule.every)}
              onChangeText={(v) => {
                const digits = v.replace(/\D/g, '');
                setCount(digits);
                const n = Number(digits);
                if (n >= 1 && n <= REPEAT_MAX) put({ ...rule, every: n });
              }}
              onBlur={() => setCount(null)}
            />
          </View>
          <View style={styles.units}>
            <Segmented
              size="small"
              accessibilityLabel="Repeat unit"
              options={UNITS}
              value={rule.unit}
              onChange={(unit) => put(repeatFor(unit, rule.every, date))}
            />
          </View>
        </View>
      )}
      {rule?.unit === 'week' && !fromDone && (
        <View style={styles.days}>
          {WEEKDAYS.map((name, i) => (
            <Chip
              key={name}
              label={name.slice(0, 2)}
              accessibilityLabel={name}
              selected={!!rule.days?.includes(i + 1)}
              onPress={() => toggle(i + 1)}
            />
          ))}
        </View>
      )}
      {rule && (
        <View style={{ gap: 4 }}>
          <Text style={small}>Next one counts from</Text>
          <View style={styles.chips}>
            <Chip label="Its date" selected={!fromDone} onPress={() => onChange({ repeat: value.repeat })} />
            <Chip label="The day I finish it" selected={fromDone} onPress={() => onChange({ repeat: value.repeat, repeatFrom: 'done' })} />
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  days: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  custom: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  units: { flexGrow: 1, flexBasis: 220 },
});
