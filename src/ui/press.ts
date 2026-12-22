// The two press looks (review of 22 Dec): buttons, tiles and icons shrink a little; rows in a list get a
// soft background, because a wide row that shrinks looks like it jumps. On the web both ease over 120 ms.
// The main buttons do the same in PressScale (controls.tsx).
import { Platform, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { motion } from './theme';

const SOFT = 'rgba(127, 127, 127, 0.16)'; // reads on light and dark
const web = Platform.OS === 'web';

const styles = StyleSheet.create({
  ease: (web
    ? {
        transitionProperty: 'transform, opacity, box-shadow',
        transitionDuration: `${motion.press}ms`,
        transitionTimingFunction: 'ease-out',
      }
    : {}) as ViewStyle,
  small: { transform: [{ scale: motion.pressScale }] },
  dim: { opacity: 0.6 },
  corner: { borderRadius: 4 }, // plus the reach: 10
});

/** The system's Reduce motion, read at the press itself. */
const lessMotion = () => web && typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A button, tile or icon. */
export const shrink = (pressed: boolean): StyleProp<ViewStyle> => [styles.ease, pressed && (lessMotion() ? styles.dim : styles.small)];

/**
 * A whole row in a list: a soft rounded patch, `reach` px past the row on every side (0 inside a menu, whose
 * lines have their own corners). Painted as a shadow, so nothing moves. Text beside a tick shrinks instead.
 */
export const rowPress = (pressed: boolean, reach = 6): StyleProp<ViewStyle> => [
  styles.ease,
  pressed && { boxShadow: `inset 0 0 0 999px ${SOFT}` + (reach ? `, 0 0 0 ${reach}px ${SOFT}` : '') },
  pressed && reach > 0 && styles.corner,
];
