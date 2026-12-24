// Four counters over the task list (Apple redesign, 24 Dec 2026): each shows only its tasks when tapped.
import { StyleSheet, Text, View } from 'react-native';
import { shrink } from '../ui/press';
import { Pressable } from '../ui/Pressable';
import { useControlFill } from '../ui/glass';
import { useTheme } from '../ui/useTheme';
import { usePane } from '../ui/useWindowSize';
import { listGroup, type Task } from './task';

export type When = 'overdue' | 'today' | 'week' | 'all';

const TILES: { when: When; label: string }[] = [
  { when: 'overdue', label: 'Overdue' },
  { when: 'today', label: 'Today' },
  { when: 'week', label: 'This week' },
  { when: 'all', label: 'All' },
];

/** `week` is today and the rest of the week to Sunday; what is overdue has a counter of its own. */
export function inWhen(t: Task, when: When, now: Date): boolean {
  if (when === 'all') return true;
  const g = listGroup(t, now);
  return g === when || (when === 'week' && g === 'today');
}

export function TaskTiles({ tasks, now, when, onChange }: { tasks: Task[]; now: Date; when: When; onChange: (w: When) => void }) {
  const t = useTheme();
  const fill = useControlFill();
  // The phone, and a list too narrow for "This week" in a quarter of it: two by two, the number at the end.
  const pane = usePane();
  const pairs = !pane || pane.width < 366;
  return (
    <View role="radiogroup" accessibilityLabel="Show" style={[styles.tiles, pairs && styles.pairs]}>
      {TILES.map((x) => {
        const n = tasks.filter((task) => inWhen(task, x.when, now)).length;
        const on = when === x.when;
        const red = x.when === 'overdue' && n > 0;
        return (
          <Pressable
            key={x.when}
            accessibilityRole="radio"
            accessibilityLabel={`${x.label}: ${n}`}
            accessibilityState={{ checked: on, selected: on }}
            onPress={() => onChange(x.when)}
            style={({ pressed }) => [
              styles.tile,
              pairs && styles.pair,
              { backgroundColor: fill, borderColor: on ? t.link : 'transparent' },
              shrink(pressed),
            ]}
          >
            <Text style={[styles.count, { color: red ? t.danger : t.ink }]}>{n}</Text>
            <Text numberOfLines={1} style={[styles.label, { color: t.ink }]}>
              {x.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  tiles: { flexDirection: 'row', gap: 8 },
  tile: { flex: 1, minWidth: 0, minHeight: 60, borderRadius: 16, borderWidth: 2, paddingHorizontal: 8, paddingVertical: 6 },
  pairs: { flexWrap: 'wrap' },
  pair: {
    flexBasis: '45%',
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    minHeight: 54,
  },
  count: { fontSize: 20, lineHeight: 26, fontWeight: '700', fontVariant: ['tabular-nums'] },
  label: { fontSize: 12, lineHeight: 16, fontWeight: '600' },
});
