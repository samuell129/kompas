// Which of Home's cards show and in what order, saved in the shared settings so both devices agree. One
// column on the phone, in that order. On a PC the rows (Ongoing, Areas) on the left in the saved order, the
// calendar on the right, the collections as one row of pictures under both (Apple redesign, 24 Dec 2026).
// Today and Habits left Home on 23 Dec 2026 (owner); a saved order may still name them.
import { readCardLayout, type CardLayout } from '../ui/cardLayout';

export type HomeCardId = 'calendar' | 'ongoing' | 'areas' | 'collections';

export const HOME_CARD_NAMES: Record<HomeCardId, string> = {
  ongoing: 'Ongoing',
  areas: 'Areas',
  collections: 'Collections',
  calendar: 'Calendar',
};
const ALL = Object.keys(HOME_CARD_NAMES) as HomeCardId[];
const ROWS = new Set<HomeCardId>(['ongoing', 'areas']);

/** On a PC only the rows change places: the calendar and the collections stand alone. */
export const sameSide = (a: HomeCardId, b: HomeCardId): boolean => ROWS.has(a) && ROWS.has(b);

export type HomeLayout = CardLayout<HomeCardId>;

export const DEFAULT_HOME_LAYOUT: HomeLayout = { order: [...ALL], hidden: [] };

export const readHomeLayout = (v: unknown): HomeLayout => readCardLayout(ALL, v);

/** Home's columns, and what stands under them. While editing hidden cards keep their place, so they can come back. */
export function homeColumns(
  layout: HomeLayout,
  { columns, editing }: { columns: 1 | 2; editing: boolean },
): { sides: HomeCardId[][]; foot: HomeCardId[] } {
  const shown = layout.order.filter((id) => editing || !layout.hidden.includes(id));
  if (columns === 1) return { sides: shown.length ? [shown] : [], foot: [] };
  const only = (keep: (id: HomeCardId) => boolean) => shown.filter(keep);
  return {
    sides: [only((id) => ROWS.has(id)), only((id) => id === 'calendar')].filter((side) => side.length > 0),
    foot: only((id) => id === 'collections'),
  };
}
