// Settings laid out in panes (owner, 14 Dec 2026; Apple redesign, 24 Dec 2026): the list in groups, each line with its
// coloured icon. On a wide PC window the chosen pane stands beside the list; elsewhere the lines also say how each is
// set, and a line opens its pane with an "‹ All settings" button back, as the system Settings app does.
import { useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../ui/Pressable';
import { deviceStorage } from '../ui/deviceStorage';
import { PageHeader } from '../ui/PageHeader';
import { PAGE_MAX } from '../ui/pageWidth';
import { PageScroll } from '../ui/PageScroll';
import { NavRow, RowGroup } from '../ui/Rows';
import { Split, useSplit } from '../ui/Sheet';
import { useTheme } from '../ui/useTheme';
import { SettingsIcon, type SettingsGlyph } from './settingsIcons';

export type Pane = {
  id: string;
  label: string;
  /** The line glyph on a tile in the pane's colour (settingsIcons). */
  icon: SettingsGlyph;
  color: string;
  /** How it is set now ("7 active", "Up to date"). */
  sub?: string;
  /** The first of a group of its own. */
  group?: boolean;
  render: () => ReactNode;
};

const KEY = 'settings.pane';

/** `open`: the pane a link from another page asks for (`/settings?pane=habits`). */
export function SettingsPanes({ panes, open }: { panes: Pane[]; open?: string }) {
  const t = useTheme();
  const wide = useSplit();
  const known = (id: string | null) => (id && panes.some((p) => p.id === id) ? id : null);
  // Wide: the last pane, else the first. Phone: the list first, as Settings opens on the phone.
  const [chosen, setChosen] = useState<string | null>(known(open ?? null) ?? (wide ? known(deviceStorage.get(KEY)) : null));
  const current = panes.find((p) => p.id === (wide ? (known(chosen) ?? panes[0].id) : chosen));

  const groups: Pane[][] = [];
  panes.forEach((p, i) => (i === 0 || p.group ? groups.push([p]) : groups[groups.length - 1].push(p)));
  const list = groups.map((g) => (
    <RowGroup key={g[0].id}>
      {g.map((p) => (
        <NavRow
          key={p.id}
          id={p.id}
          left={<SettingsIcon name={p.icon} color={p.color} />}
          title={p.label}
          value={wide ? undefined : p.sub}
          label={[p.label, p.sub].filter(Boolean).join(', ')}
          onPress={() => {
            setChosen(p.id);
            deviceStorage.set(KEY, p.id);
          }}
        />
      ))}
    </RowGroup>
  ));
  const pane = current && (
    <>
      <PageHeader title={current.label} />
      {current.render()}
    </>
  );
  const page = [styles.page, { gap: t.space.md }];

  if (wide)
    return (
      <Split
        selected={current?.id}
        list={
          <PageScroll contentContainerStyle={{ gap: 14 }}>
            <PageHeader title="Settings" />
            {list}
          </PageScroll>
        }
        detail={
          <PageScroll key={current?.id} contentContainerStyle={page} keyboardShouldPersistTaps="handled">
            {pane}
          </PageScroll>
        }
      />
    );
  return (
    <PageScroll key={current?.id ?? 'list'} contentContainerStyle={page} keyboardShouldPersistTaps="handled">
      {current ? (
        <>
          <View style={styles.start}>
            <Pressable accessibilityRole="button" accessibilityLabel="Back to Settings" hitSlop={8} onPress={() => setChosen(null)}>
              <Text style={[styles.back, { color: t.onWallLink }]}>‹ All settings</Text>
            </Pressable>
          </View>
          {pane}
        </>
      ) : (
        <>
          <PageHeader title="Settings" />
          {list}
        </>
      )}
    </PageScroll>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, paddingBottom: 120, maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center' },
  start: { alignItems: 'flex-start' },
  back: { fontSize: 16, lineHeight: 24, fontWeight: '600' },
});
