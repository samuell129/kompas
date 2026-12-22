/** Between two slices, and the roundness of a slice's corners, in px. */
const GAP = 2;
const CORNER = 4;

/**
 * One slice of a ring, from angle `a` to `b` (radians, clockwise from 12 o'clock), as a path. The path is drawn
 * smaller by its corner, and an outline in the slice's own colour (`stroke`, round joins) makes up for it: so the
 * corners come out round. A thin slice gets smaller corners, and never crosses into its neighbour.
 */
export function slicePath(a: number, b: number, inner: number, outer: number, middle: number): { d: string; stroke: number } {
  const length = ((b - a) * (inner + outer)) / 2 - GAP;
  const corner = Math.max(0.3, Math.min(CORNER, length / 2 - 0.4));
  const at = (angle: number, r: number) => `${(middle + r * Math.sin(angle)).toFixed(2)} ${(middle - r * Math.cos(angle)).toFixed(2)}`;
  const ends = (r: number): [number, number] => {
    const off = (GAP / 2 + corner) / r;
    return b - a > 2 * off ? [a + off, b - off] : [(a + b) / 2, (a + b) / 2];
  };
  const o = outer - corner;
  const i = inner + corner;
  const [o1, o2] = ends(o);
  const [i1, i2] = ends(i);
  const big = (x: number, y: number) => (y - x > Math.PI ? 1 : 0);
  return {
    d: `M${at(o1, o)}A${o} ${o} 0 ${big(o1, o2)} 1 ${at(o2, o)}L${at(i2, i)}A${i} ${i} 0 ${big(i1, i2)} 0 ${at(i1, i)}Z`,
    stroke: corner * 2,
  };
}
