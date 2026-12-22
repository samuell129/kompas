// Settings → Habits: icon, name, colour and "how" label of each active habit, order, Retire;
// retired habits fold away with Restore; Add habit. A habit's id is made once from its name
// (read, read-2…) and never changes, so renaming keeps every past tick.
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../ui/Pressable';
import { dayKey } from '../days/dates';
import { slug, uniqueId } from '../days/dayFields';
import { Button } from '../ui/controls';
import { Surface } from '../ui/glass';
import { useTheme } from '../ui/useTheme';
import { ColourPicker, HABIT_COLOURS } from './ColourPicker';
import { AddRow, EditorCard, EditText, IconButton, useSaveSettings } from './ListEditor';
import type { Habit } from './sharedSettings';
import { useSharedSettings } from './useSharedSettings';

export function HabitsEditor() {
  const t = useTheme();
  const { habits } = useSharedSettings();
  const { save, error } = useSaveSettings();
  const [showRetired, setShowRetired] = useState(false);
  // Each habit is one row; its colour, "how" label and Retire open under it (HIG disclosure-controls.md).
  const [open, setOpen] = useState<string | null>(null);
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
    const id = uniqueId(
      slug(name),
      habits.map((h) => h.id),
    );
    put([...habits, { id, name, icon: '⭐', color, from: dayKey(new Date()) }]);
  };

  return (
    <EditorCard
      title="Habits"
      hint="Open a habit to change its colour or how-label, or to retire it. Retired habits leave Today; their past ticks stay. A new habit counts from the day you add it."
      error={error}
    >
      {active.map((h, i) => (
        <Surface key={h.id} style={[styles.habit, { gap: t.space.sm }]}>
          <View style={styles.row}>
            <EditText value={h.icon} label={`Icon of ${h.name}`} style={{ width: 56 }} onSave={(icon) => change(h.id, { icon })} />
            <EditText value={h.name} label={`Name of ${h.name}`} style={{ flex: 1 }} onSave={(name) => change(h.id, { name })} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Edit ${h.name}`}
              accessibilityState={{ expanded: open === h.id }}
              hitSlop={4}
              onPress={() => setOpen(open === h.id ? null : h.id)}
              style={[styles.more, { borderColor: t.line, backgroundColor: t.glass2 }]}
            >
              <View style={[styles.swatch, { backgroundColor: h.color }]} />
              <Text style={{ color: t.mute, fontSize: 13, fontWeight: '700' }}>{open === h.id ? '▾' : '▸'}</Text>
            </Pressable>
            <IconButton label={`Move ${h.name} up`} glyph="↑" disabled={i === 0} onPress={() => moveActive(h.id, -1)} />
            <IconButton label={`Move ${h.name} down`} glyph="↓" disabled={i === active.length - 1} onPress={() => moveActive(h.id, 1)} />
          </View>
          {open === h.id && <ColourPicker value={h.color} name={h.name} onChange={(color) => change(h.id, { color })} />}
          {open === h.id && (
            <View style={styles.row}>
              <EditText
                value={h.howLabel ?? ''}
                label={`How label of ${h.name}`}
                placeholder="How I completed it"
                style={{ flex: 1 }}
                onSave={(howLabel) => change(h.id, { howLabel })}
              />
              <Button
                label="Retire"
                variant="secondary"
                accessibilityLabel={`Retire ${h.name}`}
                onPress={() => change(h.id, { retired: true })}
              />
            </View>
          )}
        </Surface>
      ))}
      <AddRow label="New habit" button="Add habit" onAdd={add} />
      {retired.length > 0 && (
        <View style={{ gap: t.space.sm }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Retired (${retired.length})`}
            accessibilityState={{ expanded: showRetired }}
            onPress={() => setShowRetired(!showRetired)}
          >
            <Text style={[t.type.body, { color: t.link, fontWeight: '600' }]}>
              {`${showRetired ? '▾' : '▸'} Retired (${retired.length})`}
            </Text>
          </Pressable>
          {showRetired &&
            retired.map((h) => (
              <View key={h.id} style={styles.row}>
                <Text style={[t.type.body, { color: t.mute, flex: 1 }]}>{`${h.icon} ${h.name}`}</Text>
                <Button
                  label="Restore"
                  variant="secondary"
                  accessibilityLabel={`Restore ${h.name}`}
                  onPress={() => change(h.id, { retired: false })}
                />
              </View>
            ))}
        </View>
      )}
    </EditorCard>
  );
}

const styles = StyleSheet.create({
  habit: { padding: 10 },
  more: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 36,
    paddingHorizontal: 10,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
  },
  swatch: { width: 16, height: 16, borderRadius: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
