// The sums behind dragging a line or a card to another place. No screen here.
export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** The list with one item moved by so many places; past an end it stops there. */
export function moved<T>(list: readonly T[], from: number, by: number): T[] {
  const next = [...list];
  if (from < 0 || from >= list.length) return next;
  const [item] = next.splice(from, 1);
  next.splice(Math.max(0, Math.min(list.length - 1, from + by)), 0, item);
  return next;
}

/** The place whose middle is nearest to the dragged one's; its own when two are as near. */
export function landing(boxes: Box[], from: number, dx: number, dy: number): number {
  const mid = (b: Box) => ({ x: b.left + b.width / 2, y: b.top + b.height / 2 });
  const me = mid(boxes[from]);
  const far = boxes.map((b) => Math.hypot(mid(b).x - me.x - dx, mid(b).y - me.y - dy));
  return far.reduce((best, d, i) => (d < far[best] ? i : best), from);
}

/** Where each one stands once `from` is at `to`, in the old order: `places(…)[i]` is the new corner of `boxes[i]`. */
export function places(boxes: Box[], from: number, to: number): { left: number; top: number }[] {
  const order = moved(
    boxes.map((_, i) => i),
    from,
    to - from,
  );
  const out = boxes.map((b) => ({ left: b.left, top: b.top }));
  const column = boxes.every((b) => Math.abs(b.left - boxes[0].left) < 2);
  let top = boxes[0].top;
  order.forEach((i, at) => {
    if (!column) out[i] = { left: boxes[at].left, top: boxes[at].top };
    else {
      out[i] = { left: boxes[i].left, top };
      const gap = at + 1 < boxes.length ? boxes[at + 1].top - boxes[at].top - boxes[at].height : 0;
      top += boxes[i].height + gap;
    }
  });
  return out;
}
