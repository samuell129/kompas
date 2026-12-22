// The drawn map (spec 8.17: always drawn, online and offline; no map service): Czechia with 10 cities and
// the places as pins from their GPS (green = visited, orange = want to go). With places abroad it shows
// Europe, fitted to all the pins, countries you've been to tinted (owner 21 Dec, travel-europe.png).
// On a region page it zooms to that region's pins. Tapping a pin opens the place.
import { Platform, StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../ui/Pressable';
import Svg, { Circle, Polygon, Text as SvgText } from 'react-native-svg';
import { useTheme } from '../ui/useTheme';
import type { Place } from './collectionsModel';
import { EUROPE } from './europeOutlines';

const CITIES: [string, number, number][] = [
  ['Prague', 14.42, 50.08], ['Brno', 16.61, 49.2], ['Ostrava', 18.29, 49.83], ['Pilsen', 13.38, 49.75], ['České Budějovice', 14.47, 48.97],
  ['Liberec', 15.06, 50.77], ['Olomouc', 17.25, 49.59], ['Hradec Králové', 15.83, 50.21], ['Karlovy Vary', 12.87, 50.23], ['Jihlava', 15.59, 49.4],
]; // prettier-ignore

/** The app's own font for the town names; SVG text otherwise falls back to the browser's serif (owner, 21 Dec). */
const MAP_FONT = Platform.OS === 'web' ? 'system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif' : 'System';

/** How a town's name is written at a zoom of `scale`. */
export const townLabel = (scale: number) => ({ fontSize: 11 / scale, fontFamily: MAP_FONT, fontWeight: '500' as const, fill: '#4a4d54' });

const W = 560;
const H = 330;
const K = Math.cos((49.8 * Math.PI) / 180) * 118;
/** Equirectangular projection at 49.8° (inventory 2.2). */
export const project = (lon: number, lat: number): [number, number] => [(lon - 12.0) * K + 14, (51.12 - lat) * 118 + 8];
/** Back from map units to (lon, lat). */
const unproject = (x: number, y: number): [number, number] => [(x - 14) / K + 12.0, 51.12 - (y - 8) / 118];
const ringPoints = (r: number[]) => {
  let out = '';
  for (let i = 0; i < r.length; i += 2) {
    const [x, y] = project(r[i], r[i + 1]);
    out += `${x.toFixed(1)},${y.toFixed(1)} `;
  }
  return out;
};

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

/** A ring's bounds, worked out once. */
const RINGS = EUROPE.flatMap((c) =>
  c.rings.map((r) => {
    let w = 180, e = -180, s = 90, n = -90;
    for (let i = 0; i < r.length; i += 2) {
      w = Math.min(w, r[i]); e = Math.max(e, r[i]);
      s = Math.min(s, r[i + 1]); n = Math.max(n, r[i + 1]);
    }
    return { id: c.id, r, w, e, s, n, p: ringPoints(r) };
  }),
); // prettier-ignore

function inside(r: number[], lon: number, lat: number): boolean {
  let hit = false;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    const [xi, yi, xj, yj] = [r[i], r[i + 1], r[j], r[j + 1]];
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

/** The country a GPS point is in (its id, "CZ"); undefined at sea or outside Europe. */
export function countryAt(lon: number, lat: number): string | undefined {
  return RINGS.find((g) => lon >= g.w && lon <= g.e && lat >= g.s && lat <= g.n && inside(g.r, lon, lat))?.id;
}

/** Where each country's name goes: the middle of its biggest piece. */
const LABELS = EUROPE.map((c) => {
  const big = RINGS.filter((g) => g.id === c.id).sort((a, b) => (b.e - b.w) * (b.n - b.s) - (a.e - a.w) * (a.n - a.s))[0];
  return { id: c.id, name: c.name, at: project((big.w + big.e) / 2, (big.s + big.n) / 2), size: (big.e - big.w) * (big.n - big.s) };
});

const inCzechFrame = ([x, y]: [number, number]) => x >= 0 && x <= W && y >= 0 && y <= H;

/** The part of the map to show. Only Czech places: as before (all of Czechia, or zoomed to the pins).
 *  Any place abroad: around all the pins, at least the size of the Czech map (or of a zoomed region). */
export function mapView(points: [number, number][], zoom: boolean): { x: number; y: number; w: number; h: number } {
  if (points.every(inCzechFrame)) return zoom ? viewOf(points) : viewOf([]);
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  // A quarter of the spread on each side, so pins and their names stay clear of the edges.
  const sx = Math.max(...xs) - Math.min(...xs);
  const sy = Math.max(...ys) - Math.min(...ys);
  let w = Math.max(sx * 1.5 + 160, zoom ? 240 : W);
  let h = Math.max(sy * 1.5 + 110, zoom ? 140 : H);
  if (w / h > W / H) h = (w * H) / W;
  else w = (h * W) / H;
  const cx = (Math.max(...xs) + Math.min(...xs)) / 2;
  const cy = (Math.max(...ys) + Math.min(...ys)) / 2;
  return { x: cx - w / 2, y: cy - h / 2, w, h };
}

export function TravelMap({ places, zoom, onOpen }: { places: Place[]; zoom?: boolean; onOpen: (id: string) => void }) {
  const t = useTheme();
  const pinned = places.filter((p) => p.gps);
  const pts = pinned.map((p) => project(p.gps!.lon, p.gps!.lat));
  const v = mapView(pts, !!zoom);
  const scale = W / v.w;
  // Any place abroad: country names instead of the Czech towns (only Praha, when it is in view).
  const europe = !pts.every(inCzechFrame);
  // Countries with a visited place get a tint; Czechia keeps its own colours.
  const been = new Set(pinned.filter((p) => p.visited).map((p) => countryAt(p.gps!.lon, p.gps!.lat)));
  // Only the rings that reach into the view are drawn.
  const [vw, vn] = unproject(v.x, v.y);
  const [ve, vs] = unproject(v.x + v.w, v.y + v.h);
  const rings = RINGS.filter((g) => g.e >= vw && g.w <= ve && g.n >= vs && g.s <= vn);
  return (
    <View testID="travel-map" style={[styles.box, { aspectRatio: W / H }]}>
      <Svg width="100%" height="100%" viewBox={`${v.x} ${v.y} ${v.w} ${v.h}`} preserveAspectRatio="xMidYMid meet">
        {rings.map((g, i) => (
          <Polygon
            key={i}
            points={g.p}
            fill={g.id === 'CZ' ? '#e9f2e4' : been.has(g.id) ? '#dcefd6' : '#f3f5f1'}
            stroke={g.id === 'CZ' ? '#7ba36a' : '#c3cbc0'}
            strokeWidth={(g.id === 'CZ' ? 2 : 1) / scale}
            strokeLinejoin="round"
          />
        ))}
        {/* The Czech border again on top, so neighbours' lines never cover it. */}
        {rings
          .filter((g) => g.id === 'CZ')
          .map((g, i) => (
            <Polygon key={`cz${i}`} points={g.p} fill="none" stroke="#7ba36a" strokeWidth={2 / scale} strokeLinejoin="round" />
          ))}
        {europe &&
          LABELS.filter(
            (l) => l.size > (v.w > W * 2 ? 4 : 0.3) && l.at[0] > v.x && l.at[0] < v.x + v.w && l.at[1] > v.y && l.at[1] < v.y + v.h,
          ).map((l) => (
            <SvgText key={l.id} x={l.at[0]} y={l.at[1]} textAnchor="middle" {...townLabel(scale)} fontWeight="600" fill="#5a635a">
              {l.name}
            </SvgText>
          ))}
        {(europe ? CITIES.slice(0, 1) : CITIES).map(([n, a, b]) => {
          const [x, y] = project(a, b);
          return [
            <Circle key={`${n}c`} cx={x} cy={y} r={2.5 / scale} fill="#8a8c91" />,
            // A light edge behind the name, so a border line running through it does not hide it.
            <SvgText key={`${n}h`} aria-hidden x={x + 4 / scale} y={y - 3 / scale} {...townLabel(scale)} fill="#f3f7f0" stroke="#f3f7f0" strokeWidth={4 / scale} strokeLinejoin="round">
              {n}
            </SvgText>,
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
  box: { width: '100%', borderRadius: 12, backgroundColor: '#e4eef5', overflow: 'hidden' },
  pinBox: { position: 'absolute', flexDirection: 'row', alignItems: 'center', gap: 3, transform: [{ translateX: -7 }, { translateY: -7 }] },
  pin: { width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: '#ffffff' },
  pinText: { fontSize: 11, fontWeight: '600', maxWidth: 110 },
});
