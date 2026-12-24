// Parts shared by the collection pages (inventory 0): covers (a picture, or a gradient card with the
// title), stars, cover tiles, small pictures of lines, number tiles, bars and the list hook.
import { Image } from 'expo-image';
import type { Href } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../ui/Pressable';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import type { IndexEntry } from '../data/fileIndex';
import { useRecordList } from '../records/useRecords';
import { homePicture } from '../settings/sharedSettings';
import { useTheme } from '../ui/useTheme';
import { gradientOf, type CollectionFolder } from './collectionsModel';
import { shrink } from '../ui/press';

export const itemHref = (id: string): Href => `/item/${id}` as Href;

/** A collection page's props: `open` is the item beside its list, on a wide PC window. */
export interface CollectionPageProps {
  onOpen: (href: Href) => void;
  open?: string;
  onClose?: () => void;
}

/** The live records of one collection folder, converted. */
export function useCollection<T>(folder: CollectionFolder, to: (e: IndexEntry) => T): T[] {
  const entries = useRecordList(folder);
  return useMemo(() => entries.map(to), [entries, to]);
}

/** Newest first: record ids are time-ordered. */
export const newestFirst = <T extends { id: string; created: string }>(a: T, b: T) => (b.created || b.id).localeCompare(a.created || a.id);

let gradientId = 0;
/** A picture when the record has one, otherwise a coloured card showing the title. `ratio` is width / height. */
export function Cover({
  title,
  sub,
  url,
  ratio = 2 / 3,
  radius = 8,
  big,
}: {
  title: string;
  sub?: string;
  url?: string;
  ratio?: number;
  radius?: number;
  big?: boolean;
}) {
  const [gid] = useState(() => `cg${++gradientId}`);
  const [a, b] = gradientOf(title);
  return (
    <View style={[styles.cover, { aspectRatio: ratio, borderRadius: radius }]}>
      {url ? (
        <Image source={{ uri: url }} style={StyleSheet.absoluteFill} contentFit="cover" accessibilityLabel={title} />
      ) : (
        <>
          <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
            <Defs>
              <LinearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0" stopColor={a} />
                <Stop offset="1" stopColor={b} />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${gid})`} />
          </Svg>
          <View style={styles.coverText}>
            <Text numberOfLines={3} style={[styles.coverTitle, big && { fontSize: 17, lineHeight: 21 }]}>
              {title}
            </Text>
            {!!sub && (
              <Text numberOfLines={1} style={[styles.coverSub, big && { fontSize: 13, lineHeight: 17 }]}>
                {sub}
              </Text>
            )}
          </View>
        </>
      )}
    </View>
  );
}

/** 1–5 stars; tap the current one to clear (inventory 0). Read-only without onChange. */
export function Stars({
  value,
  onChange,
  size = 13,
  label = 'Rating',
}: {
  value: number;
  onChange?: (n: number) => void;
  size?: number;
  label?: string;
}) {
  const t = useTheme();
  if (!onChange)
    return value ? (
      <Text accessibilityLabel={`${value} of 5 stars`} style={{ fontSize: size, letterSpacing: 1 }}>
        <Text style={{ color: t.rating }}>{'★'.repeat(value)}</Text>
        <Text style={{ color: t.line }}>{'★'.repeat(5 - value)}</Text>
      </Text>
    ) : null;
  return (
    <View style={styles.stars} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Pressable
          key={n}
          accessibilityRole="radio"
          accessibilityLabel={`${n} ${n === 1 ? 'star' : 'stars'}`}
          accessibilityState={{ checked: value === n }}
          onPress={() => onChange(value === n ? 0 : n)}
          hitSlop={4}
        >
          <Text style={{ fontSize: size, color: n <= value ? t.rating : t.line }}>★</Text>
        </Pressable>
      ))}
    </View>
  );
}

export type TileItem = { id: string; title: string; sub?: string; caption?: string; url?: string };

/** Cover tiles in rows (Want to read, Watchlist…). */
export function CoverTiles({ items, onOpen, width = 92 }: { items: TileItem[]; onOpen: (id: string) => void; width?: number }) {
  const t = useTheme();
  return (
    <View style={[styles.tiles, { gap: 12 }]}>
      {items.map((x) => (
        <Pressable
          key={x.id}
          accessibilityRole="link"
          accessibilityLabel={x.title}
          onPress={() => onOpen(x.id)}
          style={({ pressed }) => [{ width }, shrink(pressed)]}
        >
          <Cover title={x.title} sub={x.sub} url={x.url} />
          {!!x.caption && (
            <Text numberOfLines={1} style={[t.type.small, { color: t.mute, marginTop: 4 }]}>
              {x.caption}
            </Text>
          )}
        </Pressable>
      ))}
    </View>
  );
}

/** Four big numbers with a caption each. */
export function StatTiles({ stats }: { stats: { n: string | number; label: string }[] }) {
  const t = useTheme();
  return (
    <View style={[styles.stats, { gap: 8 }]}>
      {stats.map((s) => (
        <View key={s.label} style={[styles.stat, { backgroundColor: t.glass2 }]} accessible accessibilityLabel={`${s.n} ${s.label}`}>
          <Text style={{ color: t.ink, fontSize: 24, fontWeight: '700' }}>{String(s.n)}</Text>
          <Text style={[t.type.small, { color: t.mute }]}>{s.label}</Text>
        </View>
      ))}
    </View>
  );
}

/** Label, a bar as long as its share of the largest, the number. */
export function Bars({ rows }: { rows: { label: string; n: number; color: string }[] }) {
  const t = useTheme();
  const max = Math.max(1, ...rows.map((r) => r.n));
  return (
    <View style={{ gap: 6 }}>
      {rows.map((r) => (
        <View key={r.label} style={styles.barRow} accessible accessibilityLabel={`${r.label} ${r.n}`}>
          <Text numberOfLines={1} style={[t.type.small, { color: t.ink, width: 84 }]}>
            {r.label}
          </Text>
          <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            {r.n > 0 && (
              <View
                testID="bar"
                style={{ height: 10, borderRadius: 5, backgroundColor: r.color, width: `${Math.max(3, (r.n / max) * 85)}%` }}
              />
            )}
            <Text style={[t.type.small, { color: t.mute }]}>{String(r.n)}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

/** A small picture at the start of a line: the cover, or its colour; `icon` instead of a colour (recipes). */
export function Thumb({ title, url, icon, tall }: { title: string; url?: string; icon?: string; tall?: boolean }) {
  const t = useTheme();
  const size = tall ? styles.tall : styles.square;
  if (url) return <Image source={{ uri: url }} style={size} contentFit="cover" accessibilityLabel="" />;
  if (icon)
    return (
      <View testID="no-photo" style={[size, styles.iconBox, { backgroundColor: t.glass2 }]}>
        <Image source={homePicture(icon)} style={styles.icon} contentFit="cover" accessibilityLabel="" />
      </View>
    );
  return <View style={[size, { backgroundColor: gradientOf(title)[0] }]} />;
}

/** The quiet place of a picture that is not there. */
export function NoPhoto({ icon, height }: { icon: string; height: number }) {
  const t = useTheme();
  return (
    <View testID="no-photo" style={[styles.noPhoto, { height, backgroundColor: t.glass2 }]}>
      <Image source={homePicture(icon)} style={styles.bigIcon} contentFit="cover" accessibilityLabel="" />
    </View>
  );
}

const styles = StyleSheet.create({
  square: { width: 40, height: 40, borderRadius: 8 },
  tall: { width: 32, height: 46, borderRadius: 4 },
  iconBox: { alignItems: 'center', justifyContent: 'center' },
  icon: { width: 24, height: 24, borderRadius: 4 },
  noPhoto: { borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  bigIcon: { width: 64, height: 64, borderRadius: 16 },
  cover: { width: '100%', overflow: 'hidden', backgroundColor: '#8e8e93' },
  coverText: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingVertical: 6,
    paddingHorizontal: 5,
    backgroundColor: 'rgba(0,0,0,0.5)',
  }, // white reads on every gradient,
  coverTitle: { color: '#ffffff', fontWeight: '700', fontSize: 11, lineHeight: 14, letterSpacing: -0.2 },
  coverSub: { color: '#ffffff', fontSize: 11 },
  stars: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap' },
  stats: { flexDirection: 'row', flexWrap: 'wrap' },
  stat: { flexBasis: '46%', flexGrow: 1, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 8 },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
