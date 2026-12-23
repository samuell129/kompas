// Which of Home's cards show and in what order, saved in the shared settings so both devices agree. One
// column on the phone, in that order. On a PC two columns: the pictures on the left in the saved order, the
// calendar on the right. Today and Habits left Home on 23 Dec 2026 (owner); a saved order may still name them.
import { readCardLayout, type CardLayout } from '../ui/cardLayout';

export type HomeCardId = 'calendar' | 'ongoing' | 'areas' | 'collections';

export const HOME_CARD_NAMES: Record<HomeCardId, string> = {
  ongoing: 'Ongoing',
  areas: 'Areas',
  collections: 'Collections',
  calendar: 'Calendar',
};
const ALL = Object.keys(HOME_CARD_NAMES) as HomeCardId[];
const LEFT = new Set<HomeCardId>(['ongoing', 'areas', 'collections']);

/** On a PC a card stays on its side; Move earlier and later go past the cards of the other one. */
export const sameSide = (a: HomeCardId, b: HomeCardId): boolean => LEFT.has(a) === LEFT.has(b);

export type HomeLayout = CardLayout<HomeCardId>;

export const DEFAULT_HOME_LAYOUT: HomeLayout = { order: [...ALL], hidden: [] };

export const readHomeLayout = (v: unknown): HomeLayout => readCardLayout(ALL, v);

/**
 * Home's columns, each a list of rows. `pair`: there is room for Ongoing and Areas beside each other when one
 * follows the other. `shrunk`: cards with nothing in them (one line). While editing every card has a row of
 * its own, hidden ones too, so they can come back.
 */
export function homeColumns(
  layout: HomeLayout,
  { columns, pair, shrunk, editing }: { columns: 1 | 2; pair: boolean; shrunk: ReadonlySet<HomeCardId>; editing: boolean },
): HomeCardId[][][] {
  const shown = layout.order.filter((id) => editing || !layout.hidden.includes(id));
  const sides = columns === 1 ? [shown] : [shown.filter((id) => LEFT.has(id)), shown.filter((id) => !LEFT.has(id))];
  const pairs = (a: HomeCardId | undefined, b: HomeCardId) =>
    pair && !editing && ((a === 'ongoing' && b === 'areas') || (a === 'areas' && b === 'ongoing')) && !shrunk.has(a) && !shrunk.has(b);
  return sides
    .filter((side) => side.length > 0)
    .map((side) => {
      const rows: HomeCardId[][] = [];
      for (const id of side) {
        const last = rows[rows.length - 1];
        if (last?.length === 1 && pairs(last[0], id)) last.push(id);
        else rows.push([id]);
      }
      return rows;
    });
}
