// How the calendars draw an event or task: a tinted fill of its colour with a solid strip on the left
// (owner's mockup, 2026-12-14). Light: a pastel; dark: a deep tint, so white text stays readable.
import { withAlpha } from '../ui/controls';

export const tintFill = (color: string, dark: boolean) => withAlpha(color, dark ? 0.3 : 0.28);

/** The coloured strip on the left edge. */
export const STRIP = 3;
