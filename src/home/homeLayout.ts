// Phase 5 (option A, docs/mockups/dashboards.png): which of Home's cards show and in what order, saved
// in the shared settings so both devices agree. The order fills Home's grid: three columns on a wide
// PC (cards past the third stack in the last column, as Ongoing over Areas did), rows of two below
// 1100 px, one column on the phone. Collections is wide and always sits in a row of its own. A card
// with nothing in it leaves the grid as a one-line row, and the next card takes its place.

import { readCardLayout, type CardLayout } from '../ui/cardLayout';

export type HomeCardId = 'calendar' | 'habits' | 'ongoing' | 'areas' | 'collections';

export const HOME_CARD_NAMES: Record<HomeCardId, string> = {
  calendar: 'Calendar',
  habits: 'Habits',
  ongoing: 'Ongoing',
  areas: 'Areas',
  collections: 'Collections',
};
const ALL = Object.keys(HOME_CARD_NAMES) as HomeCardId[];
const WIDE = new Set<HomeCardId>(['collections']);

export type HomeLayout = CardLayout<HomeCardId>;

export const DEFAULT_HOME_LAYOUT: HomeLayout = { order: [...ALL], hidden: [] };
export const readHomeLayout = (v: unknown): HomeLayout => readCardLayout(ALL, v);

export type HomeBlock =
  | { kind: 'grid'; columns: HomeCardId[][] }
  | { kind: 'rows'; rows: HomeCardId[][] }
  | { kind: 'wide'; id: HomeCardId }
  | { kind: 'line'; id: HomeCardId }
  | { kind: 'hidden'; id: HomeCardId };

function gridOf(cards: HomeCardId[], columns: 1 | 2 | 3): HomeBlock {
  if (columns === 3) {
    // Up to three cards get a column each; more stack in the third.
    return { kind: 'grid', columns: cards.length <= 3 ? cards.map((c) => [c]) : [[cards[0]], [cards[1]], cards.slice(2)] };
  }
  const rows: HomeCardId[][] = [];
  for (let i = 0; i < cards.length; i += columns) rows.push(cards.slice(i, i + columns));
  return { kind: 'rows', rows };
}

/**
 * Home's blocks top to bottom. `shrunk`: the cards with nothing in them (one-line rows). `editing`:
 * hidden cards show as thin rows so they can come back. Runs of ordinary cards form one grid; a one-line
 * or hidden card met inside a run is put right after that grid; a wide card ends the run.
 */
export function homeBlocks(layout: HomeLayout, columns: 1 | 2 | 3, shrunk: ReadonlySet<HomeCardId>, editing: boolean): HomeBlock[] {
  const out: HomeBlock[] = [];
  let run: HomeCardId[] = [];
  let after: HomeBlock[] = [];
  const flush = () => {
    if (run.length) out.push(gridOf(run, columns));
    out.push(...after);
    run = [];
    after = [];
  };
  for (const id of layout.order) {
    if (layout.hidden.includes(id)) {
      if (editing) after.push({ kind: 'hidden', id });
    } else if (WIDE.has(id)) {
      flush();
      out.push({ kind: 'wide', id });
    } else if (shrunk.has(id)) {
      after.push({ kind: 'line', id });
    } else {
      run.push(id);
    }
  }
  flush();
  return out;
}
