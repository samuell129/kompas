/** The scale of a trend line: whole steps around the values, and one line between them. */
export function trendScale(values: number[]): { low: number; high: number } {
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const step = [1, 2, 5, 10, 20, 50, 100].find((s) => (hi - lo) / s <= 4) ?? 200;
  let low = Math.floor(lo / step) * step;
  let high = Math.ceil(hi / step) * step;
  if (low === high) {
    low = Math.max(0, low - step);
    high += step;
  }
  return { low, high };
}

export type Point = [x: number, y: number];

/** The days with a value, as runs of days that follow each other. */
export function runs(values: (number | null)[]): number[][] {
  const out: number[][] = [];
  values.forEach((v, i) => {
    if (v === null) return;
    const last = out[out.length - 1];
    if (last && last[last.length - 1] === i - 1) last.push(i);
    else out.push([i]);
  });
  return out;
}

/** A smooth line through the points that never swings above or below them (monotone cubic). */
export function smooth(p: Point[]): string {
  const n = p.length;
  const slope = p.slice(1).map((q, i) => (q[1] - p[i][1]) / (q[0] - p[i][0]));
  const tangent = p.map((_, i) => {
    if (i === 0) return slope[0] ?? 0;
    if (i === n - 1) return slope[n - 2];
    const [a, b] = [slope[i - 1], slope[i]];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  const f = (x: number) => x.toFixed(1);
  let d = `M${f(p[0][0])} ${f(p[0][1])}`;
  for (let i = 1; i < n; i++) {
    const h = (p[i][0] - p[i - 1][0]) / 3;
    d += `C${f(p[i - 1][0] + h)} ${f(p[i - 1][1] + tangent[i - 1] * h)} ${f(p[i][0] - h)} ${f(p[i][1] - tangent[i] * h)} ${f(p[i][0])} ${f(p[i][1])}`;
  }
  return d;
}
