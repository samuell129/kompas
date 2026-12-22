// A row pulled sideways with a finger (22 Dec 2026): to the right for one action, to the left for another. A
// shortcut only: what it does is also a button somewhere, so nothing is lost with a mouse, a keyboard or a
// screen reader. Web (the iPhone app is the web app); a touch only, never a mouse.
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Platform, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { useReducedMotion } from './appearance';
import { easeTo } from './motion';
import { pageZoom } from './useWindowSize';

export interface SwipeAction {
  label: string;
  /** Names of the picture: iOS, then web. */
  icon: [string, string];
  color: string;
  /** True once the row is to go; false (it failed) brings it back. */
  run: () => Promise<boolean>;
  /** It only asks something: the row goes back to its place first. */
  asks?: boolean;
}

/** Sideways before anything moves; and how far, or how fast, a pull must go to count. */
const START = 10;
const FAR = 0.36;
const FLICK = 50;
const FAST = 0.6; // px per ms
/** The iPhone's own "back" swipe starts here. */
const EDGE = 24;
const OUT_MS = 180;
const SHUT_MS = 200;
const BACK_MS = 260;

type Phase = 'rest' | 'pull' | 'back' | 'gone' | 'shut';
interface Look {
  phase: Phase;
  dx: number;
  width: number;
  height: number;
}
const REST: Look = { phase: 'rest', dx: 0, width: 0, height: 0 };

export function SwipeRow({ right, left, children }: { right: SwipeAction; left: SwipeAction; children: ReactNode }) {
  const still = useReducedMotion();
  const box = useRef<ComponentRef<typeof View>>(null);
  const [look, setLook] = useState<Look>(REST);
  const now = useRef({ right, left, still });
  useEffect(() => {
    now.current = { right, left, still };
  });

  useEffect(() => {
    const el = Platform.OS === 'web' ? (box.current as unknown as HTMLElement | null) : null;
    if (!el) return;
    let from: { id: number; x: number; y: number } | null = null;
    let size = { width: 0, height: 0 };
    let dx = 0;
    let trail: { x: number; at: number }[] = [];
    let pulling = false;
    let busy = false;
    let quietUntil = 0;
    let gone = false; // the row left the page
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const wait = (ms: number) =>
      new Promise<void>((done) => {
        const id = setTimeout(() => {
          timers.delete(id);
          done();
        }, ms);
        timers.add(id);
      });
    const show = (phase: Phase, x = 0) => {
      if (!gone) setLook({ phase, dx: x, ...size });
    };

    const back = async () => {
      show('back');
      await wait(now.current.still ? 0 : BACK_MS);
      if (!pulling && !busy) show('rest');
    };
    const act = async (dir: 1 | -1) => {
      const action = dir > 0 ? now.current.right : now.current.left;
      if (action.asks) {
        void back();
        void action.run();
        return;
      }
      busy = true;
      show('gone', dir * size.width);
      if (!now.current.still) await wait(OUT_MS);
      show('shut', dir * size.width);
      if (!now.current.still) await wait(SHUT_MS);
      const ok = await action.run();
      // The list drops the row by itself; one that is still here (it failed) comes back.
      if (ok) await wait(400);
      busy = false;
      show('rest');
    };

    const down = (e: PointerEvent) => {
      if (busy || from || e.pointerType === 'mouse' || !e.isPrimary || e.clientX < EDGE) return;
      from = { id: e.pointerId, x: e.clientX, y: e.clientY };
      quietUntil = 0;
      pulling = false;
      dx = 0;
    };
    const move = (e: PointerEvent) => {
      if (!from || e.pointerId !== from.id) return;
      const zoom = pageZoom();
      const x = (e.clientX - from.x) / zoom;
      const y = (e.clientY - from.y) / zoom;
      if (!pulling) {
        if (Math.abs(y) > START && Math.abs(y) >= Math.abs(x)) from = null; // the page scrolls
        if (!from || Math.abs(x) <= START) return;
        const r = el.getBoundingClientRect();
        size = { width: r.width / zoom, height: r.height / zoom };
        pulling = true;
        trail = [];
        el.setPointerCapture?.(e.pointerId);
      }
      dx = x - Math.sign(x) * Math.min(START, Math.abs(x)); // no jump when it starts
      trail = [...trail.filter((p) => e.timeStamp - p.at < 100), { x, at: e.timeStamp }];
      show('pull', dx);
    };
    const up = (e: PointerEvent) => {
      if (!from || e.pointerId !== from.id) return;
      from = null;
      if (!pulling) return;
      pulling = false;
      quietUntil = e.timeStamp + 400; // the press that ends a pull opens nothing
      const dir = dx < 0 ? -1 : 1;
      const first = trail[0];
      const last = trail[trail.length - 1];
      const fast = last.at > first.at && e.timeStamp - last.at < 60 ? (dir * (last.x - first.x)) / (last.at - first.at) : 0;
      const far = dir * dx;
      if ((far > FAR * size.width && fast > -FAST / 2) || (far > FLICK && fast > FAST)) void act(dir);
      else void back();
    };
    const cancel = (e: PointerEvent) => {
      if (!from || e.pointerId !== from.id) return;
      from = null;
      if (pulling) {
        pulling = false;
        void back();
      }
    };
    const click = (e: MouseEvent) => {
      if (!busy && e.timeStamp >= quietUntil) return;
      e.stopPropagation();
      e.preventDefault();
    };

    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', cancel);
    el.addEventListener('click', click, true);
    return () => {
      gone = true;
      timers.forEach(clearTimeout);
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', cancel);
      el.removeEventListener('click', click, true);
    };
  }, []);

  const { phase, dx, width, height } = look;
  const rest = phase === 'rest';
  const action = dx < 0 ? left : right;
  const armed = Math.abs(dx) > FAR * width;
  const ease = (what: string, ms: number) => (still ? null : easeTo(what, ms));
  const slide = phase === 'gone' ? ease('transform', OUT_MS) : phase === 'back' ? ease('transform', BACK_MS) : null;
  return (
    <View
      ref={box}
      testID="swipe-row"
      style={[
        styles.box,
        !rest && styles.cut,
        phase === 'gone' && { height },
        phase === 'shut' && [{ height: 0 }, ease('height', SHUT_MS)],
      ]}
    >
      {(phase === 'pull' || phase === 'gone' || phase === 'shut') && (
        <View
          aria-hidden
          testID="swipe-action"
          pointerEvents="none"
          style={[
            styles.under,
            dx < 0 ? { right: 0, justifyContent: 'flex-end' } : { left: 0 },
            { width: Math.abs(dx), backgroundColor: action.color },
            phase === 'gone' && ease('width', OUT_MS),
          ]}
        >
          <View style={[{ transform: [{ scale: armed && !still ? 1.2 : 0.9 }] }, ease('transform', 140)]}>
            <SymbolView name={{ ios: action.icon[0], android: action.icon[1], web: action.icon[1] } as never} tintColor="#ffffff" size={20} />
          </View>
          {Math.abs(dx) > 96 && (
            <Text numberOfLines={1} style={[styles.label, dx < 0 && styles.first]}>
              {action.label}
            </Text>
          )}
        </View>
      )}
      <View style={[!rest && { transform: [{ translateX: dx }] }, slide]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Up and down stay the page's own scrolling; sideways is ours.
  box: { touchAction: 'pan-y pinch-zoom' } as unknown as ViewStyle,
  cut: { overflow: 'hidden', userSelect: 'none' } as ViewStyle,
  under: { position: 'absolute', top: 3, bottom: 3, borderRadius: 10, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, overflow: 'hidden' },
  label: { color: '#ffffff', fontSize: 14, fontWeight: '600' },
  first: { order: -1 } as unknown as object,
});
