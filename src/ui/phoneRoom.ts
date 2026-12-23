// The room at the foot of the phone: the bar with the round "+" beside it. On the narrowest phones (and with
// large text) five tabs and the "+" do not fit in one row; the "+" then sits above the bar, and what floats
// over the page (focus timer, workout, Undo) and the page's own foot move up by its height.
import { useWindowSize } from './useWindowSize';

/** The "+" and the bar are equally high. */
export const NEW_SIZE = 62;
export const NEW_GAP = 8;
/** Room a page leaves at its foot on the phone so its last row scrolls clear of the floating bar. */
export const PHONE_BAR_ROOM = 120;
/** Below this width the "+" sits above the bar. */
const STACKED_BELOW = 360;

/** How much higher things float because the "+" sits above the bar; 0 where it sits beside it. */
export function usePhoneLift(): number {
  return useWindowSize().width < STACKED_BELOW ? NEW_SIZE + NEW_GAP : 0;
}
