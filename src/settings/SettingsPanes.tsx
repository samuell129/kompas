// Settings laid out in panes (owner, 2026-12-14; HIG settings.md: a settings window switches between
// panes of related settings and restores the most recently viewed one). Wide windows show the pane
// list on the left and one pane on the right; phones show the list as grouped rows, and a row opens
// its pane with an "‹ All settings" button back, as the system Settings app does.
import { useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useWindowSize } from '../ui/useWindowSize';
import { Pressable } from '../ui/Pressable';
import { deviceStorage } from '../ui/deviceStorage';
import { GlassCard } from '../ui/glass';
import { SIDEBAR_MIN_WIDTH } from '../ui/GlassTabBar';
import { useTheme } from '../ui/useTheme';
import { SettingsIcon, type SettingsGlyph } from './settingsIcons';
import { PAGE_MAX } from '@/src/ui/pageWidth';
import { PageScroll } from '../ui/PageScroll';
import { SECTION_HEADING } from '../ui/heading';

/** The selected row: Action Blue, 5.57:1 behind white text (Apple DESIGN.md review, 2026-12-14). */
const SELECTED = '#0066CC';

export type Pane = {
  id: string;
  label: string;
  /** The line glyph on a tile in the pane's colour (settingsIcons). */
  icon: SettingsGlyph;
  color: string;
  /** One line under the label: the pane's state ("7 active", "Up to date"). */
  sub?: string;
  /** Rows sit in groups; a new group starts at each pane with `group` set. */
  group?: string;
  render: () => ReactNode;
};

const KEY = 'settings.pane';

function PaneRow({ pane, selected, onPress, chevron }: { pane: Pane; selected: boolean; onPress: () => void; chevron: boolean }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={pane.sub ? `${pane.label}, ${pane.sub}` : pane.label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        styles.row,
        selected && { backgroundColor: SELECTED },
        !selected && (pressed || hovered) && { backgroundColor: t.glass2 },
      ]}
    >
      <SettingsIcon name={pane.icon} color={pane.color} selected={selected} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={[styles.label, { color: selected ? t.onFill : t.ink }]}>
          {pane.label}
        </Text>
        {pane.sub ? (
          <Text numberOfLines={1} style={[t.type.small, { color: selected ? t.onFill : t.mute }]}>
            {pane.sub}
          </Text>
        ) : null}
      </View>
      {chevron ? <Text style={[styles.chevron, { color: t.mute }]}>›</Text> : null}
    </Pressable>
  );
}

/** The pane list, split into its groups. */
function PaneList({
  panes,
  chosen,
  onChoose,
  chevrons,
}: {
  panes: Pane[];
  chosen: string | null;
  onChoose: (id: string) => void;
  chevrons: boolean;
}) {
  const t = useTheme();
  const groups: Pane[][] = [];
  panes.forEach((p, i) => (i === 0 || p.group ? groups.push([p]) : groups[groups.length - 1].push(p)));
  return (
    <View style={{ gap: t.space.md }}>
      {groups.map((g) => (
        <View key={g[0].id} style={{ gap: 6 }}>
          {g[0].group ? (
            <Text {...SECTION_HEADING} style={[styles.groupTitle, { color: t.onWall2 }]}>
              {g[0].group}
            </Text>
          ) : null}
          <GlassCard style={styles.listCard}>
            {g.map((p, i) => (
              <View key={p.id}>
                {i > 0 ? <View style={[styles.sep, { backgroundColor: t.line }]} /> : null}
                <PaneRow pane={p} selected={chosen === p.id} chevron={chevrons} onPress={() => onChoose(p.id)} />
              </View>
            ))}
          </GlassCard>
        </View>
      ))}
    </View>
  );
}

/** `open`: the pane a link from another page asks for (`/settings?pane=habits`). */
export function SettingsPanes({ panes, open }: { panes: Pane[]; open?: string }) {
  const t = useTheme();
  const { width } = useWindowSize();
  const wide = width >= SIDEBAR_MIN_WIDTH;
  const remembered = deviceStorage.get(KEY);
  const known = (id: string | null) => (id && panes.some((p) => p.id === id) ? id : null);
  // Wide: the last pane, else the first. Phone: the list first, as Settings opens on the phone.
  const [chosen, setChosen] = useState<string | null>(known(open ?? null) ?? (wide ? known(remembered) : null));
  const choose = (id: string | null) => {
    setChosen(id);
    if (id) deviceStorage.set(KEY, id);
  };
  const current = panes.find((p) => p.id === (wide ? (known(chosen) ?? panes[0].id) : chosen));

  if (wide) {
    return (
      <View style={[styles.split, { gap: t.space.lg }]}>
        <ScrollView style={styles.side} contentContainerStyle={styles.sidePad}>
          <PaneList panes={panes} chosen={current?.id ?? null} onChoose={choose} chevrons={false} />
        </ScrollView>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={[styles.panePad, { gap: t.space.md }]} keyboardShouldPersistTaps="handled">
          {current?.render()}
        </ScrollView>
      </View>
    );
  }
  return (
    <PageScroll
      title={current?.label ?? 'Settings'}
      contentContainerStyle={[styles.phonePad, { gap: t.space.md }]}
      keyboardShouldPersistTaps="handled"
    >
      {current ? (
        <>
          <Pressable accessibilityRole="button" accessibilityLabel="Back to Settings" hitSlop={8} onPress={() => setChosen(null)}>
            <Text style={[styles.back, { color: t.onWall }]}>‹ All settings</Text>
          </Pressable>
          {current.render()}
        </>
      ) : (
        <PaneList panes={panes} chosen={null} onChoose={choose} chevrons />
      )}
    </PageScroll>
  );
}

const styles = StyleSheet.create({
  split: { flex: 1, flexDirection: 'row', paddingHorizontal: 16, maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center' },
  side: { width: 280, flexGrow: 0 },
  sidePad: { paddingBottom: 24 },
  panePad: { paddingBottom: 120 },
  phonePad: { paddingHorizontal: 16, paddingBottom: 120, maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center' },
  listCard: { padding: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12 },
  label: { fontSize: 16, fontWeight: '600' },
  chevron: { fontSize: 24, lineHeight: 26 },
  sep: { height: StyleSheet.hairlineWidth, marginLeft: 52 },
  groupTitle: { fontSize: 13, fontWeight: '600', paddingHorizontal: 12 },
  back: { fontSize: 17, fontWeight: '600' },
});
