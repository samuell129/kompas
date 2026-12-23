// The plugin's hub tiles: the row of quick tiles (Today, This week, This month, This quarter; a label,
// a value, "Open") and the parts (a picture, the part's name, one line about it).
import type { Href } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useWindowSize } from '../ui/useWindowSize';
import { GlassCard } from '../ui/glass';
import { useTheme } from '../ui/useTheme';
import { Pictures, TWO_IN_ROW } from '../ui/Pictures';
import { PageHeader, type Fact, type PageAction } from '../ui/PageHeader';
import { partColumns, quickColumns, rowsOf } from './tileGrid';
import { shrink } from '../ui/press';

/** Below this window width the tiles go two to a row (the page header's phone width). */
const PHONE_MAX = 600;

export type Quick = {
  label: string;
  value: string;
  /** What the value belongs to (a deadline's project), in place of "Open". */
  of?: string;
  href: string;
};
export type Part = { label: string; picture: string; sub: string; href: string };

export function QuickTiles({ tiles, onOpen }: { tiles: Quick[]; onOpen: (href: Href) => void }) {
  const t = useTheme();
  const phone = useWindowSize().width < PHONE_MAX;
  return (
    <View style={{ gap: t.space.sm }}>
      {rowsOf(tiles, quickColumns(phone)).map((row, r) => (
        <View key={r} style={[styles.row, { gap: t.space.sm }]}>
          {row.map((q, i) =>
            q ? (
              <Pressable
                key={q.label}
                accessibilityRole="button"
                accessibilityLabel={q.label}
                accessibilityHint={q.of ? `${q.value}, ${q.of}` : q.value}
                onPress={() => onOpen(q.href as Href)}
                style={({ pressed }) => [styles.cell, shrink(pressed)]}
              >
                <GlassCard style={{ gap: 2 }}>
                  <Text style={[t.type.small, { color: t.mute }]}>{q.label}</Text>
                  <Text style={[t.type.section, { color: t.ink }]} numberOfLines={1}>
                    {q.value}
                  </Text>
                  <Text style={[t.type.small, { color: t.link }]} numberOfLines={1}>
                    {q.of ?? 'Open'}
                  </Text>
                </GlassCard>
              </Pressable>
            ) : (
              <View key={`gap${i}`} style={styles.cell} />
            ),
          )}
        </View>
      ))}
    </View>
  );
}

/** The parts of an area as pictures with a line under them, in full rows (A3 Gallery, step 6). */
export function PartPictures({ parts, onOpen }: { parts: Part[]; onOpen: (href: Href) => void }) {
  const { width } = useWindowSize();
  const inRow = width < TWO_IN_ROW ? 2 : partColumns(parts.length, width < PHONE_MAX);
  const size = width >= 1180 ? 84 : width >= PHONE_MAX ? 72 : width >= 360 ? 68 : 56;
  return (
    <View style={{ marginVertical: 8 }}>
      <Pictures
        items={parts.map((p) => ({
          picture: p.picture,
          name: p.label,
          line: p.sub,
          testID: 'part-tile',
          onPress: () => onOpen(p.href as Href),
        }))}
        inRow={inRow}
        size={size}
        gap={18}
      />
    </View>
  );
}

/** An area or collection page's top: the one page header (phase 2) with the page's picture. */
export function AreaHeader({
  picture,
  title,
  sub,
  action,
  action2,
  links,
}: {
  picture: string;
  title: string;
  sub: string | Fact[];
  action?: PageAction;
  action2?: PageAction;
  links?: PageAction[];
}) {
  return <PageHeader picture={picture} title={title} facts={sub} action={action} action2={action2} links={links} />;
}

/** A number over its label in a light box (the Journal card's stats). */
export function StatBox({ value, label, a11y }: { value: string; label: string; a11y?: string }) {
  const t = useTheme();
  const phone = useWindowSize().width < PHONE_MAX; // two in a row: four broke "month" in the middle
  return (
    <View
      style={[
        styles.statBox,
        phone && { flexGrow: 1, flexShrink: 0, flexBasis: '40%' },
        { backgroundColor: t.glass2, borderColor: t.edge },
      ]}
    >
      <Stat value={value} label={label} a11y={a11y} />
    </View>
  );
}

/** A big number over its label, as in the plugin's stats rows. */
export function Stat({ value, label, a11y }: { value: string; label: string; a11y?: string }) {
  const t = useTheme();
  return (
    <View accessible accessibilityLabel={a11y ?? `${label}: ${value}`} style={{ flex: 1, gap: 2 }}>
      <Text style={[t.type.section, { color: t.ink }]}>{value}</Text>
      <Text style={[t.type.small, { color: t.mute }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  cell: { flex: 1, minWidth: 0 },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' },
  statBox: { flex: 1, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, padding: 12, minHeight: 72, justifyContent: 'center' },
});
