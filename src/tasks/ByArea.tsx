// Tasks by area (A3 Gallery, step 5): the area's picture and name on the wallpaper, its tasks by date under it.
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { GlassCard } from '../ui/glass';
import { SECTION_HEADING } from '../ui/heading';
import { LongList } from '../ui/LongList';
import { useTheme } from '../ui/useTheme';
import { AreaPicture } from './TaskRow';
import { areaColumns, tasksByArea, type AreaGroup } from './areaGroups';
import type { Task } from './task';

const PICTURE = 40;
/** Not in the style sheet: there the card's own padding, set inline, would win on the web. */
const CARD = { paddingHorizontal: 14, paddingVertical: 6 };

function Heading({ group }: { group: AreaGroup }) {
  const t = useTheme();
  return (
    <View style={styles.head}>
      {group.id === 'none' ? (
        <View style={[styles.plain, { backgroundColor: t.control }]}>
          <SymbolView name={{ ios: 'tray', android: 'inbox', web: 'inbox' } as never} tintColor={t.mute} size={22} />
        </View>
      ) : (
        <View aria-hidden>
          <AreaPicture area={group.id} size={PICTURE} />
        </View>
      )}
      <Text {...SECTION_HEADING} style={[styles.name, { color: t.onWall }]}>
        {group.name}
      </Text>
      <Text style={[t.type.small, { color: t.onWall2 }]}>{`${group.tasks.length} open`}</Text>
    </View>
  );
}

export function ByArea({
  tasks,
  two,
  row,
}: {
  /** The open ones. */
  tasks: Task[];
  /** Room for two groups side by side. */
  two: boolean;
  /** `alone`: its group has the whole width. */
  row: (task: Task, place: { alone: boolean; first: boolean }) => ReactNode;
}) {
  const t = useTheme();
  const columns = areaColumns(tasksByArea(tasks), two);
  if (!columns.length) return null;
  return (
    <View style={styles.columns}>
      {columns.map((groups) => (
        <View key={groups[0].id} style={[styles.column, { gap: t.space.lg }]}>
          {groups.map((g) => (
            <View key={g.id} testID={`area-${g.id}`} style={{ gap: 10 }}>
              <Heading group={g} />
              <GlassCard style={CARD}>
                <LongList items={g.tasks} row={(x, i) => row(x, { alone: columns.length === 1, first: i === 0 })} what={g.name} />
              </GlassCard>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: 16, marginTop: 4 },
  column: { flex: 1, minWidth: 0 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 4 },
  plain: { width: PICTURE, height: PICTURE, borderRadius: PICTURE * 0.24, alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 20, fontWeight: '700', letterSpacing: -0.3 },
});
