// The plugin's card grid (obsidian_glass vault.css): 12 columns, cards side by side at set widths on
// the PC. The window decides, with the daily note's breakpoint (owner, 2026-12-14): under 861 px every
// card takes the whole row. Until the grid has measured itself (and in tests) every card does too.
import { Children, createContext, useContext, useState, type ReactNode } from 'react';
import { Platform, View, type DimensionValue } from 'react-native';
import { useWindowSize } from './useWindowSize';
import { SIDEBAR_MIN_WIDTH } from './GlassTabBar';

export type SpanSize = 4 | 5 | 6 | 7 | 8 | 12;

const GAP = 14;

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

const GridWidth = createContext(0);

export function CardGrid({ children }: { children: ReactNode }) {
  const [width, setWidth] = useState(0);
  return (
    <View
      // One pixel of slack: a measured width like 1092.8 can arrive rounded up, and a row that is a
      // fraction of a pixel too wide wraps its last card.
      onLayout={(e) => setWidth(Math.max(0, Math.floor(e.nativeEvent.layout.width) - 1))}
      style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'stretch', gap: GAP }}
    >
      <GridWidth.Provider value={width}>{children}</GridWidth.Provider>
    </View>
  );
}

/** One card's place in the grid; `s` is its width in twelfths on a wide screen. */
export function Span({ s = 12, children }: { s?: SpanSize; children: ReactNode }) {
  const width = useContext(GridWidth);
  const windowWidth = useWindowSize().width;
  return <View style={{ width: spanWidth(s, width, windowWidth), flexDirection: 'column' }}>{children}</View>;
}

/** Cards of one size, `columns` in a row: as wide as each other and all as high as the highest. In one
 *  column (the phone) each keeps its own height. A card fills its place with `flexGrow: 1`. */
export function EvenGrid({ columns, children }: { columns: number; children: ReactNode }) {
  const cells = Children.map(children, (child) => <View style={{ flexDirection: 'column', minWidth: 0 }}>{child}</View>);
  const even = columns > 1 && Platform.OS === 'web';
  return (
    <View
      style={
        even
          ? ({ display: 'grid', gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`, gridAutoRows: '1fr', gap: GAP } as object)
          : { gap: GAP }
      }
    >
      {cells}
    </View>
  );
}
