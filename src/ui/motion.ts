// The app's few movements (review of 22 Dec): a dialog grows in, the Undo message rises in and fades out, a
// tick pops. Plain CSS on the element itself, so no layout changes. With Reduce motion only the fades stay.
// On a phone build (not the web) they are off.
import { useEffect, useState } from 'react';
import { Platform, StyleSheet, type TextStyle, type ViewStyle } from 'react-native';
import { useReducedMotion } from './appearance';

const web = Platform.OS === 'web';
export const OUT = 'cubic-bezier(0.23, 1, 0.32, 1)';
/** How long the Undo message takes to fade away; it ends when its time is up, not after. */
export const FADE_OUT_MS = 180;

/** A change of `what` that eases over `ms`. Leave it out with Reduce motion. */
export const easeTo = (what: string, ms: number) =>
  (web ? { transitionProperty: what, transitionDuration: `${ms}ms`, transitionTimingFunction: OUT } : {}) as unknown as ViewStyle;

const move = (frames: object, ms: number) =>
  (web
    ? { animationKeyframes: [frames], animationDuration: `${ms}ms`, animationTimingFunction: OUT, animationFillMode: 'both' }
    : {}) as unknown as ViewStyle;

/** How long the line takes across a finished task. */
export const STRIKE_MS = 260;
const forever = (web ? { animationIterationCount: 'infinite', animationTimingFunction: 'linear' } : {}) as unknown as ViewStyle;

const styles = StyleSheet.create({
  grow: move({ from: { transform: 'scale(0.96)' }, to: { transform: 'scale(1)' } }, 200),
  rise: move({ from: { opacity: 0, transform: 'translateY(16px)' }, to: { opacity: 1, transform: 'translateY(0)' } }, 200),
  fadeIn: move({ from: { opacity: 0 }, to: { opacity: 1 } }, 200),
  fadeOut: move({ from: { opacity: 1 }, to: { opacity: 0 } }, FADE_OUT_MS),
  strike: move({ from: { backgroundSize: '0% 1.5px' }, to: { backgroundSize: '100% 1.5px' } }, STRIKE_MS),
  turn: { ...move({ from: { transform: 'rotate(0deg)' }, to: { transform: 'rotate(360deg)' } }, 1000), ...forever },
  pop: move({ '0%': { transform: 'scale(0.8)' }, '50%': { transform: 'scale(1.15)' }, '100%': { transform: 'scale(1)' } }, 240),
});

/** How long a menu takes to go back into its button. */
export const SHRINK_MS = 140;
const menu = StyleSheet.create({
  open: move({ from: { opacity: 0, transform: 'scale(0.6, 0.4)' }, to: { opacity: 1, transform: 'scale(1)' } }, 220),
  close: move({ from: { opacity: 1, transform: 'scale(1)' }, to: { opacity: 0, transform: 'scale(0.6, 0.4)' } }, SHRINK_MS),
  sheetOpen: move(
    { from: { opacity: 0, transform: 'scale(0.16)' }, '45%': { opacity: 1 }, to: { opacity: 1, transform: 'scale(1)' } },
    300,
  ),
  sheetClose: move({ from: { opacity: 1, transform: 'scale(1)' }, to: { opacity: 0, transform: 'scale(0.16)' } }, SHRINK_MS),
  shadeOpen: move({ from: { opacity: 0 }, to: { opacity: 1 } }, 200),
  shadeClose: move({ from: { opacity: 1 }, to: { opacity: 0 } }, SHRINK_MS),
});

/**
 * A menu that comes out of its button and goes back into it. Draw it while `there`; while `leaving` it is only
 * a picture (no presses, not read out). With less motion, and in the phone build, it goes at once.
 */
export function useGrowFrom(open: boolean, kind: 'menu' | 'sheet' = 'menu') {
  const still = useReducedMotion() || !web;
  const [stays, setStays] = useState(open);
  if (open && !stays) setStays(true);
  if (!open && stays && still) setStays(false);
  const leaving = !open && stays && !still;
  useEffect(() => {
    if (!leaving) return;
    const id = setTimeout(() => setStays(false), SHRINK_MS);
    return () => clearTimeout(id);
  }, [leaving]);
  const [on, off] = kind === 'menu' ? [menu.open, menu.close] : [menu.sheetOpen, menu.sheetClose];
  /** `x`, `y`: the button's middle, measured from the menu's top left corner (CSS lengths). */
  const from = (x: string, y: string) => (still ? null : [leaving ? off : on, { transformOrigin: `${x} ${y}` }]);
  return { there: open || leaving, leaving, from, shade: leaving ? menu.shadeClose : menu.shadeOpen };
}

/** On a dialog's card; its backdrop fades by itself (Modal). */
export const useGrowIn = () => (useReducedMotion() ? null : styles.grow);

/** On a message at the bottom: in when it appears, out while `leaving`. */
export function useRise(leaving = false) {
  const less = useReducedMotion();
  return leaving ? styles.fadeOut : less ? styles.fadeIn : styles.rise;
}

/** Something that goes on: it turns round and round (not with Reduce motion: leave it out there). */
export const useTurn = () => styles.turn;

/** True from the moment `on` turns true, never for one that was already on when the page opened. */
function useTurnedOn(on: boolean) {
  const [was, setWas] = useState(on);
  const [turned, setTurned] = useState(false);
  if (was !== on) {
    setWas(on);
    setTurned(on);
  }
  return turned && on;
}

/** On a tick: once each time `on` turns true. */
export function usePop(on: boolean) {
  const less = useReducedMotion();
  return useTurnedOn(on) && !less ? styles.pop : null;
}

const line = StyleSheet.create({
  plain: { textDecorationLine: 'line-through' },
  // A background on the words themselves runs on from row to row, which a line-through can't.
  drawn: {
    backgroundImage: 'linear-gradient(currentColor, currentColor)',
    backgroundRepeat: 'no-repeat',
    backgroundPosition: '0 56%',
    printColorAdjust: 'exact',
    WebkitPrintColorAdjust: 'exact',
  } as unknown as TextStyle,
});

/** On the words of something finished (a Text of their own inside the row's): the line is drawn when it gets done. */
export function useStrike(done: boolean) {
  const less = useReducedMotion();
  const drawn = useTurnedOn(done) && web && !less;
  return done ? (drawn ? [line.drawn, styles.strike as TextStyle] : line.plain) : null;
}
