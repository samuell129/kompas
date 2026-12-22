// The app's few movements (review of 22 Dec): a dialog grows in, the Undo message rises in and fades out, a
// tick pops. Plain CSS on the element itself, so no layout changes. With Reduce motion only the fades stay.
// On a phone build (not the web) they are off.
import { useState } from 'react';
import { Platform, StyleSheet, type ViewStyle } from 'react-native';
import { useReducedMotion } from './appearance';

const web = Platform.OS === 'web';
const OUT = 'cubic-bezier(0.23, 1, 0.32, 1)';
/** How long the Undo message takes to fade away; it ends when its time is up, not after. */
export const FADE_OUT_MS = 180;

const move = (frames: object, ms: number) =>
  (web
    ? { animationKeyframes: [frames], animationDuration: `${ms}ms`, animationTimingFunction: OUT, animationFillMode: 'both' }
    : {}) as unknown as ViewStyle;

const styles = StyleSheet.create({
  grow: move({ from: { transform: 'scale(0.96)' }, to: { transform: 'scale(1)' } }, 200),
  rise: move({ from: { opacity: 0, transform: 'translateY(16px)' }, to: { opacity: 1, transform: 'translateY(0)' } }, 200),
  fadeIn: move({ from: { opacity: 0 }, to: { opacity: 1 } }, 200),
  fadeOut: move({ from: { opacity: 1 }, to: { opacity: 0 } }, FADE_OUT_MS),
  pop: move({ '0%': { transform: 'scale(0.8)' }, '50%': { transform: 'scale(1.15)' }, '100%': { transform: 'scale(1)' } }, 240),
});

/** On a dialog's card; its backdrop fades by itself (Modal). */
export const useGrowIn = () => (useReducedMotion() ? null : styles.grow);

/** On a message at the bottom: in when it appears, out while `leaving`. */
export function useRise(leaving = false) {
  const less = useReducedMotion();
  return leaving ? styles.fadeOut : less ? styles.fadeIn : styles.rise;
}

/** On a tick: once each time `on` turns true, never for one that was already on when the page opened. */
export function usePop(on: boolean) {
  const less = useReducedMotion();
  const [was, setWas] = useState(on);
  const [turned, setTurned] = useState(false);
  if (was !== on) {
    setWas(on);
    setTurned(on);
  }
  return turned && on && !less ? styles.pop : null;
}
