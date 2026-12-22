// A chart you slide over (22 Dec 2026): the place nearest to the finger or the mouse is picked, and the numbers
// beside the chart change to it. A finger's pick stays until a touch elsewhere, a mouse lets go when it leaves,
// arrow keys move it. Up and down stays the page's own scrolling. Web (the iPhone app is the web app).
import { useEffect, useRef, type ComponentRef, type ReactNode, type RefObject } from 'react';
import { Platform, View, type ViewStyle } from 'react-native';

type Box = ComponentRef<typeof View>;
const element = (ref: RefObject<Box | null>) => (Platform.OS === 'web' ? (ref.current as unknown as HTMLElement | null) : null);

/** Calls `letGo` at a press anywhere outside the view. */
export function useLetGo(ref: RefObject<Box | null>, letGo: () => void) {
  const now = useRef(letGo);
  useEffect(() => {
    now.current = letGo;
  });
  useEffect(() => {
    if (!element(ref)) return;
    const down = (e: PointerEvent) => {
      if (!element(ref)?.contains(e.target as Node)) now.current();
    };
    document.addEventListener('pointerdown', down, true);
    return () => document.removeEventListener('pointerdown', down, true);
  }, [ref]);
}

/** The place with a value nearest to `at` (a fraction of a place is fine); -1 when there is none. */
export function nearest(at: number, count: number, has: (i: number) => boolean): number {
  let best = -1;
  for (let i = 0; i < count; i++) if (has(i) && (best < 0 || Math.abs(i - at) < Math.abs(best - at))) best = i;
  return best;
}

/** Where a key goes from `picked` (-1: nothing yet, so the last one); null for a key that is not ours. */
export function keyTo(key: string, picked: number, count: number, has: (i: number) => boolean): number | null {
  if (key === 'Escape') return picked < 0 ? null : -1;
  const by = key === 'ArrowLeft' || key === 'ArrowDown' ? -1 : key === 'ArrowRight' || key === 'ArrowUp' ? 1 : 0;
  if (!by && key !== 'Home' && key !== 'End') return null;
  const step = by || (key === 'Home' ? 1 : -1);
  let i = key === 'Home' ? 0 : key === 'End' || picked < 0 ? count - 1 : picked + by;
  if (by && picked < 0) return nearest(count - 1, count, has);
  while (i >= 0 && i < count && !has(i)) i += step;
  return i >= 0 && i < count ? i : picked;
}

const every = () => true;

export function ChartSlide({
  label,
  valueText,
  count,
  picked,
  onPick,
  place = (x) => x * count - 0.5,
  has = every,
  style,
  children,
}: {
  label: string;
  /** What a screen reader says for the place picked, or for the chart at rest. */
  valueText: string;
  count: number;
  /** -1: nothing. */
  picked: number;
  onPick: (i: number) => void;
  /** From how far across the chart (0 to 1) to a place; by default the places share the width evenly. */
  place?: (x: number) => number;
  /** False for a place without a value: it is passed over. */
  has?: (i: number) => boolean;
  style?: ViewStyle;
  children: ReactNode;
}) {
  const box = useRef<Box>(null);
  const now = useRef({ count, picked, onPick, place, has });
  useEffect(() => {
    now.current = { count, picked, onPick, place, has };
  });
  useLetGo(box, () => now.current.picked >= 0 && now.current.onPick(-1));

  useEffect(() => {
    const el = element(box);
    if (!el) return;
    let before = -1; // what was picked before this touch
    const pick = (i: number) => {
      if (i !== now.current.picked) now.current.onPick(i);
    };
    const at = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const { count: n, place: to, has: ok } = now.current;
      if (r.width) pick(nearest(to((e.clientX - r.left) / r.width), n, ok));
    };
    const down = (e: PointerEvent) => {
      before = now.current.picked;
      at(e);
    };
    // The touch turned into scrolling the page: as if it never happened.
    const cancel = () => pick(before);
    const leave = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && document.activeElement !== el) pick(-1);
    };
    const blur = () => pick(-1);
    const key = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const to = keyTo(e.key, now.current.picked, now.current.count, now.current.has);
      if (to === null) return;
      e.preventDefault();
      e.stopPropagation();
      pick(to);
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', at);
    el.addEventListener('pointercancel', cancel);
    el.addEventListener('pointerleave', leave);
    el.addEventListener('blur', blur);
    el.addEventListener('keydown', key);
    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', at);
      el.removeEventListener('pointercancel', cancel);
      el.removeEventListener('pointerleave', leave);
      el.removeEventListener('blur', blur);
      el.removeEventListener('keydown', key);
    };
  }, []);

  return (
    <View
      ref={box}
      accessible
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={1}
      aria-valuemax={count}
      aria-valuenow={picked < 0 ? count : picked + 1}
      aria-valuetext={valueText}
      style={[sideways, style]}
    >
      {children}
    </View>
  );
}

const sideways = { touchAction: 'pan-y pinch-zoom', userSelect: 'none', borderRadius: 8 } as unknown as ViewStyle;
