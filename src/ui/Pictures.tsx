// Pictures standing on the wallpaper with a name and one line under them (A3 Gallery): Home's shelves, the
// Collections page and the parts of Personal and Work.
import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';
import { homePicture } from '../settings/sharedSettings';
import { useTheme } from './appearance';
import { SIDEBAR_MIN_WIDTH } from './GlassTabBar';
import { Pressable } from './Pressable';
import { shrink } from './press';
import { useWindowSize } from './useWindowSize';

export interface Picture {
  picture: string;
  name: string;
  /** A count under the name. */
  line?: string;
  /** After the line, in the warning colour: "2 overdue". */
  warn?: string;
  onPress: () => void;
  testID?: string;
}

/** Below this the text is large on a phone: two pictures in a row, so a name keeps its line. */
export const TWO_IN_ROW = 300;

/** Breaks two counts only after the comma: "8 open tasks," over "3 projects". */
const whole = (line: string) =>
  line.includes(', ')
    ? line
        .split(', ')
        .map((x) => x.replace(/ /g, '\u00a0'))
        .join(', ')
    : line;

export function Pictures({
  items,
  inRow,
  size,
  gap,
}: {
  items: Picture[];
  inRow: number;
  size: number;
  /** Between rows. */ gap?: number;
}) {
  const t = useTheme();
  const { width } = useWindowSize();
  return (
    <View style={[styles.wrap, { rowGap: gap ?? t.space.md }]}>
      {items.map((p) => (
        <Pressable
          key={p.name}
          testID={p.testID}
          accessibilityRole="button"
          accessibilityLabel={p.name}
          accessibilityHint={[p.line, p.warn].filter(Boolean).join(', ') || undefined}
          onPress={p.onPress}
          style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
            styles.item,
            { width: `${100 / inRow}%` },
            hovered && { transform: [{ translateY: -2 }] },
            shrink(pressed),
          ]}
        >
          <View style={{ borderRadius: size * 0.24, boxShadow: t.dark ? '0 6px 16px rgba(0,0,0,0.4)' : '0 6px 16px rgba(0,0,0,0.14)' }}>
            <Image
              accessibilityLabel=""
              source={homePicture(p.picture)}
              style={{ width: size, height: size, borderRadius: size * 0.24 }}
              contentFit="cover"
            />
          </View>
          <View style={styles.names}>
            <Text
              style={[
                styles.name,
                (width < SIDEBAR_MIN_WIDTH || width >= 1160) && styles.larger,
                { color: t.onWall },
                (width < 360 || size < 70) && { fontSize: 12 },
                size >= 100 && styles.large,
              ]}
              numberOfLines={2}
            >
              {p.name}
            </Text>
            {p.line && (
              <Text style={[styles.line, { color: t.onWall2 }]} numberOfLines={2}>
                {whole(p.warn ? `${p.line}, ` : p.line)}
                {p.warn && <Text style={{ color: t.onWallDanger }}>{p.warn.replace(/ /g, '\u00a0')}</Text>}
              </Text>
            )}
          </View>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  item: { alignItems: 'center', gap: 6 },
  names: { gap: 1, maxWidth: '100%' },
  name: { fontSize: 13, fontWeight: '500', textAlign: 'center' },
  larger: { fontSize: 14, fontWeight: '600' },
  large: { fontSize: 16, fontWeight: '600', marginTop: 4 },
  line: { fontSize: 13, lineHeight: 17, textAlign: 'center' },
});
