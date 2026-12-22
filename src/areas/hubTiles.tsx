// The plugin's hub tiles: the row of quick tiles (Today, This week, This month, This quarter; a label,
// a value, "Open") and the card of part tiles (an icon, the part's name, one line about it).
import type { Href } from 'expo-router';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { homePicture } from '../settings/sharedSettings';
import { GlassCard } from '../ui/glass';
import { useTheme } from '../ui/useTheme';
import { PageHeader, type Fact, type PageAction } from '../ui/PageHeader';
import { partColumns, quickColumns, rowsOf } from './tileGrid';
import { shrink } from '../ui/press';

/** Below this window width the tiles go two to a row (the page header's phone width). */
const PHONE_MAX = 600;

export type Quick = { label: string; value: string; href: string };
export type Part = { label: string; picture: string; sub: string; href: string; warn?: boolean };

export function QuickTiles({ tiles, onOpen }: { tiles: Quick[]; onOpen: (href: Href) => void }) {
  const t = useTheme();
  const phone = useWindowDimensions().width < PHONE_MAX;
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
                accessibilityHint={q.value}
                onPress={() => onOpen(q.href as Href)}
                style={({ pressed }) => [styles.cell, shrink(pressed)]}
              >
                <GlassCard style={{ gap: 2 }}>
                  <Text style={[t.type.small, { color: t.mute }]}>{q.label}</Text>
                  <Text style={[t.type.section, { color: t.ink }]} numberOfLines={1}>
                    {q.value}
                  </Text>
                  <Text style={[t.type.small, { color: t.link }]}>Open</Text>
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

/** The parts of an area, each its own glass card (Hallmark B, 18 Dec: no card around them), in full rows. */
export function PartTiles({ parts, onOpen }: { parts: Part[]; onOpen: (href: Href) => void }) {
  const t = useTheme();
  const phone = useWindowDimensions().width < PHONE_MAX;
  return (
    <View style={{ gap: t.space.sm }}>
      {rowsOf(parts, partColumns(parts.length, phone)).map((row, r) => (
        <View key={r} style={[styles.row, { gap: t.space.sm }]}>
          {row.map((p, i) =>
            p ? (
              <Pressable
                key={p.label}
                accessibilityRole="button"
                accessibilityLabel={p.label}
                accessibilityHint={p.sub}
                onPress={() => onOpen(p.href as Href)}
                style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
                  styles.cell,
                  shrink(pressed),
                  hovered && { transform: [{ translateY: -1 }] },
                ]}
              >
                <GlassCard testID="part-tile" style={styles.part}>
                  <Image accessibilityLabel="" source={homePicture(p.picture)} style={styles.picture} contentFit="cover" />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text numberOfLines={1} style={[t.type.body, { color: t.ink, fontWeight: '700' }]}>
                      {p.label}
                    </Text>
                    <Text style={[t.type.small, { color: p.warn ? t.danger : t.mute }]} numberOfLines={2}>
                      {p.sub}
                    </Text>
                  </View>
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
  return (
    <View style={[styles.statBox, { backgroundColor: t.glass2, borderColor: t.edge }]}>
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
  // One size for every tile, room for a second line under the name (owner, 20 Dec: they differed).
  part: { flex: 1, minHeight: 86, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 },
  picture: { width: 40, height: 40, borderRadius: 10 },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' },
  statBox: { flex: 1, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, padding: 12, minHeight: 72, justifyContent: 'center' },
});
