// Settings → Habits: icon, name, colour and "how" label of each active habit, order, Retire;
// retired habits fold away with Restore; Add habit. A habit's id is made once from its name
// (read, read-2…) and never changes, so renaming keeps every past tick.
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { slug, uniqueId } from '../days/dayFields';
import { Button } from '../ui/controls';
import { Surface } from '../ui/glass';
import { useTheme } from '../ui/useTheme';
import { AddRow, EditorCard, EditText, IconButton, useSaveSettings } from './ListEditor';
import type { Habit } from './sharedSettings';
import { useSharedSettings } from './useSharedSettings';

/** The seven habit colours of the spec. */
export const HABIT_COLOURS = [
  { hex: '#FF3B30', name: 'red' },
  { hex: '#FF9500', name: 'orange' },
  { hex: '#FFCC00', name: 'yellow' },
  { hex: '#34C759', name: 'green' },
  { hex: '#007AFF', name: 'blue' },
  { hex: '#AF52DE', name: 'purple' },
  { hex: '#FF2D55', name: 'pink' },
];

export function HabitsEditor() {
  const t = useTheme();
  const { habits } = useSharedSettings();
  const { save, error } = useSaveSettings();
  const [showRetired, setShowRetired] = useState(false);
  const put = (next: Habit[]) => save({ habits: next });
  const change = (id: string, patch: Partial<Habit>) => put(habits.map((h) => (h.id === id ? { ...h, ...patch } : h)));

  const active = habits.filter((h) => !h.retired);
  const retired = habits.filter((h) => h.retired);

  // Order is among the active habits; retired ones keep their place in the file.
  const moveActive = (id: string, by: number) => {
    const i = habits.findIndex((h) => h.id === id);
    let j = i + by;
    while (j >= 0 && j < habits.length && habits[j].retired) j += by;
    if (j < 0 || j >= habits.length) return;
    const next = [...habits];
    [next[i], next[j]] = [next[j], next[i]];
    put(next);
  };

  const add = (name: string) => {
    const used = new Set(habits.map((h) => h.color));
    const color = HABIT_COLOURS.find((c) => !used.has(c.hex))?.hex ?? HABIT_COLOURS[habits.length % 7].hex;
    const id = uniqueId(slug(name), habits.map((h) => h.id));
    put([...habits, { id, name, icon: '⭐', color }]);
  };

  return (
    <EditorCard title="Habits" hint="Retired habits leave Today; their past ticks stay." error={error}>
      {active.map((h, i) => (
        <Surface key={h.id} style={[styles.habit, { gap: t.space.sm }]}>
          <View style={styles.row}>
            <EditText value={h.icon} label={`Icon of ${h.name}`} style={{ width: 56 }} onSave={(icon) => change(h.id, { icon })} />
            <EditText value={h.name} label={`Name of ${h.name}`} style={{ flex: 1 }} onSave={(name) => change(h.id, { name })} />
            <IconButton label={`Move ${h.name} up`} glyph="↑" disabled={i === 0} onPress={() => moveActive(h.id, -1)} />
            <IconButton label={`Move ${h.name} down`} glyph="↓" disabled={i === active.length - 1} onPress={() => moveActive(h.id, 1)} />
          </View>
          <View style={[styles.row, { flexWrap: 'wrap' }]}>
            {HABIT_COLOURS.map((c) => (
              <Pressable
                key={c.hex}
                accessibilityRole="radio"
                accessibilityLabel={`${h.name} ${c.name}`}
                accessibilityState={{ selected: h.color.toUpperCase() === c.hex }}
                onPress={() => change(h.id, { color: c.hex })}
                hitSlop={3}
                style={[
                  styles.swatch,
                  { backgroundColor: c.hex },
                  h.color.toUpperCase() === c.hex && { borderColor: t.ink, borderWidth: 2.5 },
                ]}
              />
            ))}
          </View>
          <View style={styles.row}>
            <EditText
              value={h.howLabel ?? ''}
              label={`How label of ${h.name}`}
              placeholder="How I completed it"
              style={{ flex: 1 }}
              onSave={(howLabel) => change(h.id, { howLabel })}
            />
            <Button label="Retire" variant="secondary" accessibilityLabel={`Retire ${h.name}`} onPress={() => change(h.id, { retired: true })} />
          </View>
        </Surface>
      ))}
      <AddRow label="New habit" button="Add habit" onAdd={add} />
      {retired.length > 0 && (
        <View style={{ gap: t.space.sm }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Retired (${retired.length})`}
            accessibilityState={{ expanded: showRetired }}
            onPress={() => setShowRetired(!showRetired)}>
            <Text style={[t.type.body, { color: t.link, fontWeight: '600' }]}>
              {`${showRetired ? '▾' : '▸'} Retired (${retired.length})`}
            </Text>
          </Pressable>
          {showRetired &&
            retired.map((h) => (
              <View key={h.id} style={styles.row}>
                <Text style={[t.type.body, { color: t.mute, flex: 1 }]}>{`${h.icon} ${h.name}`}</Text>
                <Button label="Restore" variant="secondary" accessibilityLabel={`Restore ${h.name}`} onPress={() => change(h.id, { retired: false })} />
              </View>
            ))}
        </View>
      )}
    </EditorCard>
  );
}

const styles = StyleSheet.create({
  habit: { padding: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  swatch: { width: 26, height: 26, borderRadius: 13, borderWidth: 0, borderColor: 'transparent' },
});
