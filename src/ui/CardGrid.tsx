// The plugin's card grid (obsidian_glass vault.css): 12 columns, cards side by side at set widths on
// the PC. The window decides, with the daily note's breakpoint (owner, 2026-12-14): under 861 px every
// card takes the whole row. Until the grid has measured itself (and in tests) every card does too.
import { createContext, useContext, useState, type ReactNode } from 'react';
import { View, type DimensionValue } from 'react-native';
import { OnSheetContext } from './appearance';
import { useWindowSize } from './useWindowSize';
import { SIDEBAR_MIN_WIDTH } from './GlassTabBar';

export type SpanSize = 4 | 5 | 6 | 7 | 8 | 12;

const GAP = 14;
/** On the PC's sheet the cards have no box: only room keeps their columns apart. */
const SHEET_GAP = 36;

/** Columns a span takes in a window `windowWidth` wide. */
export function spanColumns(span: number, windowWidth: number): number {
  return windowWidth < SIDEBAR_MIN_WIDTH ? 12 : span;
}

/** A span's width in a grid `width` wide (its measured size) inside a window `windowWidth` wide. */
export function spanWidth(span: number, width: number, windowWidth: number, gap = GAP): DimensionValue {
  if (width <= 0) return '100%';
  const cols = spanColumns(span, windowWidth);
  const col = (width - 11 * gap) / 12;
  return cols * col + (cols - 1) * gap;
}

const Grid = createContext({ width: 0, gap: GAP });

export function CardGrid({ children }: { children: ReactNode }) {
  const [width, setWidth] = useState(0);
  const gap = useContext(OnSheetContext) ? SHEET_GAP : GAP;
  return (
    <View
      // One pixel of slack: a measured width like 1092.8 can arrive rounded up, and a row that is a
      // fraction of a pixel too wide wraps its last card.
      onLayout={(e) => setWidth(Math.max(0, Math.floor(e.nativeEvent.layout.width) - 1))}
      style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'stretch', columnGap: gap, rowGap: GAP }}
    >
      <Grid.Provider value={{ width, gap }}>{children}</Grid.Provider>
    </View>
  );
}

/** One card's place in the grid; `s` is its width in twelfths on a wide screen. */
export function Span({ s = 12, children }: { s?: SpanSize; children: ReactNode }) {
  const { width, gap } = useContext(Grid);
  const windowWidth = useWindowSize().width;
  return <View style={{ width: spanWidth(s, width, windowWidth, gap), flexDirection: 'column' }}>{children}</View>;
}
