// The sums behind a picture under the fingers: where a swipe ends, how far a zoom goes. No screen here.
export interface View {
  scale: number;
  /** How far the picture's middle is from the frame's. */
  x: number;
  y: number;
}
export interface Frame {
  width: number;
  height: number;
  /** The picture as drawn in the frame, before any zoom. */
  imageWidth: number;
  imageHeight: number;
}
export const WHOLE: View = { scale: 1, x: 0, y: 0 };
const MAX = 5;
const within = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n)) || 0;

/** The file a swipe ends on: a third of the frame, or a quick flick. */
export function swipeTo({ dx, ms, width, index, count }: { dx: number; ms: number; width: number; index: number; count: number }): number {
  const far = Math.abs(dx) > width / 3 || (Math.abs(dx) > 24 && Math.abs(dx) / Math.max(1, ms) > 0.4);
  return far ? within(index - Math.sign(dx), 0, count - 1) : index;
}

/** Zoomed to `scale` with `at` (measured from the frame's middle) staying where it is. */
export const zoomAt = (v: View, scale: number, at: { x: number; y: number }): View => ({
  scale,
  x: at.x - ((at.x - v.x) * scale) / v.scale,
  y: at.y - ((at.y - v.y) * scale) / v.scale,
});

/** Back inside: no empty edge where there is picture left, no smaller than the frame. */
export function keepIn(v: View, f: Frame): View {
  const scale = within(v.scale, 1, MAX);
  const x = Math.max(0, (f.imageWidth * scale - f.width) / 2);
  const y = Math.max(0, (f.imageHeight * scale - f.height) / 2);
  return { scale, x: within(v.x, -x, x), y: within(v.y, -y, y) };
}
