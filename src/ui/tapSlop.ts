// DESIGN.md: at least 44 by 44 px to a finger, however low a button looks.
import type { Insets } from 'react-native';
import { TOUCH } from './touch';

/** The hitSlop that makes a control of this height 44 px high to a finger; nothing with a mouse. */
export const tapSlop = (height: number): Insets | undefined =>
  TOUCH && height < 44 ? { top: (44 - height) / 2, bottom: (44 - height) / 2 } : undefined;
