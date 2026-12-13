// The plugin's hub tiles: the row of quick tiles (Today, This week, This month, This quarter; a label,
// a value, "Open") and the card of part tiles (an icon, the part's name, one line about it).
import type { Href } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Card } from '../ui/Card';
import { Span } from '../ui/CardGrid';
import { GlassCard } from '../ui/glass';
import { useTheme } from '../ui/useTheme';

export type Quick = { label: string; value: string; href: string };
export type Part = { label: string; icon: string; sub: string; href: string; warn?: boolean };

export function QuickTiles({ tiles, onOpen }: { tiles: Quick[]; onOpen: (href: Href) => void }) {
  const t = useTheme();
  return (
    <View style={[styles.wrap, { gap: t.space.sm }]}>
      {tiles.map((q) => (
        <Pressable
          key={q.label}
          accessibilityRole="button"
          accessibilityLabel={q.label}
          accessibilityHint={q.value}
          onPress={() => onOpen(q.href as Href)}
          style={({ pressed }) => [styles.quick, pressed && { opacity: 0.7 }]}
        >
          <GlassCard style={{ gap: 2 }}>
            <Text style={[t.type.small, { color: t.mute }]}>{q.label}</Text>
            <Text style={[t.type.section, { color: t.ink }]} numberOfLines={1}>
              {q.value}
            </Text>
            <Text style={[t.type.small, { color: t.link }]}>Open</Text>
          </GlassCard>
        </Pressable>
      ))}
    </View>
  );
}

export function PartTiles({ title, parts, onOpen }: { title: string; parts: Part[]; onOpen: (href: Href) => void }) {
  const t = useTheme();
  return (
    <Span>
      <Card title={title}>
        <View style={[styles.wrap, { gap: t.space.sm }]}>
          {parts.map((p) => (
            <Pressable
              key={p.label}
              accessibilityRole="button"
              accessibilityLabel={p.label}
              accessibilityHint={p.sub}
              onPress={() => onOpen(p.href as Href)}
              style={({ pressed }) => [
                styles.part,
                { backgroundColor: t.glass2, borderColor: t.edge, borderRadius: t.radii.card, padding: t.space.md },
                pressed && { opacity: 0.7 },
              ]}
            >
              <Text style={styles.icon}>{p.icon}</Text>
              <Text style={[t.type.body, { color: t.ink, fontWeight: '700' }]}>{p.label}</Text>
              <Text style={[t.type.small, { color: p.warn ? t.danger : t.mute }]} numberOfLines={1}>
                {p.sub}
              </Text>
            </Pressable>
          ))}
        </View>
      </Card>
    </Span>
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
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  quick: { flexGrow: 1, flexBasis: 160 },
  part: { flexGrow: 1, flexBasis: 140, gap: 2, borderWidth: StyleSheet.hairlineWidth },
  icon: { fontSize: 22 },
});
