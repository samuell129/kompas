// The drawn map of Czechia (spec 8.17: always drawn, online and offline; no map service): the country's
// outline, 10 cities, and the places as pins from their GPS (green = visited, orange = want to go).
// On a region page it zooms to that region's pins. Tapping a pin opens the place.
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Polygon, Text as SvgText } from 'react-native-svg';
import { useTheme } from '../ui/useTheme';
import type { Place } from './collectionsModel';

/** Czechia's outline, simplified (lon, lat). */
const BORDER: [number, number][] = [
  [12.09, 50.25], [12.5, 50.4], [13.0, 50.5], [13.5, 50.7], [13.9, 50.79], [14.3, 51.05], [14.8, 50.88], [15.03, 51.01], [15.4, 50.8],
  [16.0, 50.63], [16.4, 50.66], [16.2, 50.42], [16.6, 50.17], [16.9, 50.42], [17.25, 50.33], [17.7, 50.32], [18.05, 50.06], [18.55, 49.92],
  [18.85, 49.52], [18.4, 49.32], [17.95, 49.0], [17.4, 48.81], [16.95, 48.62], [16.5, 48.8], [16.0, 48.75], [15.4, 48.98], [15.0, 49.0],
  [14.72, 48.6], [14.3, 48.56], [13.83, 48.77], [13.4, 49.05], [13.0, 49.3], [12.55, 49.65], [12.4, 49.97], [12.2, 50.15],
]; // prettier-ignore
const CITIES: [string, number, number][] = [
  ['Praha', 14.42, 50.08], ['Brno', 16.61, 49.2], ['Ostrava', 18.29, 49.83], ['Plzeň', 13.38, 49.75], ['České Budějovice', 14.47, 48.97],
  ['Liberec', 15.06, 50.77], ['Olomouc', 17.25, 49.59], ['Hradec Králové', 15.83, 50.21], ['Karlovy Vary', 12.87, 50.23], ['Jihlava', 15.59, 49.4],
]; // prettier-ignore

/** The app's own font for the town names; SVG text otherwise falls back to the browser's serif (owner, 21 Dec). */
const MAP_FONT = Platform.OS === 'web' ? 'system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif' : 'System';

/** How a town's name is written at a zoom of `scale`. */
export const townLabel = (scale: number) => ({ fontSize: 11 / scale, fontFamily: MAP_FONT, fontWeight: '500' as const, fill: '#6e7178' });

const W = 560;
const H = 330;
const K = Math.cos((49.8 * Math.PI) / 180) * 118;
/** Equirectangular projection at 49.8° (inventory 2.2). */
export const project = (lon: number, lat: number): [number, number] => [(lon - 12.0) * K + 14, (51.12 - lat) * 118 + 8];

/** The part of the map to show: the whole country, or around the given points (kept to the map's shape). */
export function viewOf(points: [number, number][]): { x: number; y: number; w: number; h: number } {
  if (!points.length) return { x: 0, y: 0, w: W, h: H };
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  // At least about a fifth of the country, so a single pin still shows the towns around it.
  let w = Math.max(Math.max(...xs) - Math.min(...xs) + 120, 240);
  let h = Math.max(Math.max(...ys) - Math.min(...ys) + 90, 140);
  if (w / h > W / H) h = (w * H) / W;
  else w = (h * W) / H;
  w = Math.min(w, W);
  h = Math.min(h, H);
  const cx = (Math.max(...xs) + Math.min(...xs)) / 2;
  const cy = (Math.max(...ys) + Math.min(...ys)) / 2;
  return { x: Math.max(0, Math.min(W - w, cx - w / 2)), y: Math.max(0, Math.min(H - h, cy - h / 2)), w, h };
}

export function TravelMap({ places, zoom, onOpen }: { places: Place[]; zoom?: boolean; onOpen: (id: string) => void }) {
  const t = useTheme();
  const pinned = places.filter((p) => p.gps);
  const pts = pinned.map((p) => project(p.gps!.lon, p.gps!.lat));
  const v = zoom ? viewOf(pts) : viewOf([]);
  const scale = W / v.w;
  return (
    <View testID="travel-map" style={[styles.box, { aspectRatio: W / H }]}>
      <Svg width="100%" height="100%" viewBox={`${v.x} ${v.y} ${v.w} ${v.h}`} preserveAspectRatio="xMidYMid meet">
        <Polygon
          points={BORDER.map(([a, b]) => project(a, b).join(',')).join(' ')}
          fill="#e9f2e4"
          stroke="#7ba36a"
          strokeWidth={2 / scale}
        />
        {CITIES.map(([n, a, b]) => {
          const [x, y] = project(a, b);
          return [
            <Circle key={`${n}c`} cx={x} cy={y} r={2.5 / scale} fill="#8a8c91" />,
            <SvgText key={`${n}t`} x={x + 4 / scale} y={y - 3 / scale} {...townLabel(scale)}>
              {n}
            </SvgText>,
          ];
        })}
      </Svg>
      {pinned.map((p, i) => {
        const [x, y] = pts[i];
        return (
          <Pressable
            key={p.id}
            accessibilityRole="link"
            accessibilityLabel={p.visited ? `${p.name}, visited` : p.name}
            onPress={() => onOpen(p.id)}
            hitSlop={6}
            style={[styles.pinBox, { left: `${((x - v.x) / v.w) * 100}%`, top: `${((y - v.y) / v.h) * 100}%` }]}
          >
            <View style={[styles.pin, { backgroundColor: p.visited ? t.success : t.warning }]} />
            <Text numberOfLines={1} style={[styles.pinText, { color: t.onLight }]}>
              {p.name}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { width: '100%', borderRadius: 12, backgroundColor: '#f6f9fb', overflow: 'hidden' },
  pinBox: { position: 'absolute', flexDirection: 'row', alignItems: 'center', gap: 3, transform: [{ translateX: -7 }, { translateY: -7 }] },
  pin: { width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: '#ffffff' },
  pinText: { fontSize: 11, fontWeight: '600', maxWidth: 110 },
});
