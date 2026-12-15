// The plugin's hub tiles: the row of quick tiles (Today, This week, This month, This quarter; a label,
// a value, "Open") and the card of part tiles (an icon, the part's name, one line about it).
import type { Href } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { homePicture } from '../settings/sharedSettings';
import { Button } from '../ui/controls';
import { GlassCard } from '../ui/glass';
import { useTheme } from '../ui/useTheme';
import { TitleRow } from '../ui/TitleRow';

export type Quick = { label: string; value: string; href: string };
export type Part = { label: string; icon: string; picture?: string; sub: string; href: string; warn?: boolean };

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

/** The parts of an area as a row of tiles in one card (owner's mockup 2026-12-14): an icon, the name, one line. */
export function PartTiles({ parts, onOpen }: { parts: Part[]; onOpen: (href: Href) => void }) {
  const t = useTheme();
  return (
    <GlassCard style={{ padding: t.space.md }}>
      <View style={[styles.wrap, { gap: t.space.sm }]}>
        {parts.map((p) => (
          <Pressable
            key={p.label}
            accessibilityRole="button"
            accessibilityLabel={p.label}
            accessibilityHint={p.sub}
            onPress={() => onOpen(p.href as Href)}
            style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
              styles.part,
              { backgroundColor: hovered ? t.glass : t.glass2, borderColor: t.edge, borderRadius: 14 },
              pressed && { opacity: 0.7 },
            ]}
          >
            {p.picture ? (
              <Image source={homePicture(p.picture)} style={styles.picture} contentFit="cover" />
            ) : (
              <View style={[styles.picture, styles.emojiBox, { backgroundColor: t.dark ? 'rgba(255,255,255,0.08)' : '#ffffff' }]}>
                <Text style={styles.icon}>{p.icon}</Text>
              </View>
            )}
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={1} style={[t.type.body, { color: t.ink, fontWeight: '700' }]}>
                {p.label}
              </Text>
              <Text style={[t.type.small, { color: p.warn ? t.danger : t.mute }]} numberOfLines={1}>
                {p.sub}
              </Text>
            </View>
          </Pressable>
        ))}
      </View>
    </GlassCard>
  );
}

/** An area page's top (owner's mockup 2026-12-14): its picture, large title and line, and buttons on the right. */
export function AreaHeader({
  picture,
  title,
  sub,
  buttons,
}: {
  picture: string;
  title: string;
  sub: string;
  buttons: { label: string; onPress: () => void }[];
}) {
  const t = useTheme();
  return (
    <View style={[styles.head, { gap: t.space.md }]}>
      <TitleRow>
        <View style={[styles.wrap, { alignItems: 'center', gap: t.space.md, flexShrink: 1 }]}>
          <Image source={homePicture(picture)} style={{ width: 60, height: 60, borderRadius: 15 }} contentFit="cover" />
          <View style={{ flexShrink: 1 }}>
            <Text accessibilityRole="header" style={[t.type.largeTitle, { color: t.onWall }]}>
              {title}
            </Text>
            <Text style={{ color: t.onWall2, fontSize: 15, fontWeight: '600' }}>{sub}</Text>
          </View>
        </View>
      </TitleRow>
      <View style={[styles.wrap, { gap: 6 }]}>
        {buttons.map((b) => (
          <Button key={b.label} label={b.label} variant="secondary" onPress={b.onPress} />
        ))}
      </View>
    </View>
  );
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
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  quick: { flexGrow: 1, flexBasis: 160 },
  part: {
    flexGrow: 1,
    flexBasis: 180,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  picture: { width: 40, height: 40, borderRadius: 10 },
  emojiBox: { alignItems: 'center', justifyContent: 'center' },
  icon: { fontSize: 22 },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' },
  statBox: { flex: 1, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, padding: 12, minHeight: 72, justifyContent: 'center' },
});
