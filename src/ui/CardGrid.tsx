// The plugin's card grid (obsidian_glass vault.css): 12 columns, cards side by side at set widths on
// the PC. At 900 px and under, spans 4, 5, 7 and 8 take the whole row; at 620 px and under, so does 6.
// Until the grid has measured itself (and in tests) every card takes the whole row.
import { createContext, useContext, useState, type ReactNode } from 'react';
import { View, type DimensionValue } from 'react-native';

export type SpanSize = 4 | 5 | 6 | 7 | 8 | 12;

const GAP = 14;

export function spanColumns(span: number, width: number): number {
  if (width <= 620) return 12;
  if (width <= 900 && span !== 6) return 12;
  return span;
}

export function spanWidth(span: number, width: number, gap = GAP): DimensionValue {
  if (width <= 0) return '100%';
  const cols = spanColumns(span, width);
  const col = (width - 11 * gap) / 12;
  return cols * col + (cols - 1) * gap;
}

const GridWidth = createContext(0);

export function CardGrid({ children }: { children: ReactNode }) {
  const [width, setWidth] = useState(0);
  return (
    <View
      onLayout={(e) => setWidth(Math.floor(e.nativeEvent.layout.width))}
      style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'stretch', gap: GAP }}
    >
      <GridWidth.Provider value={width}>{children}</GridWidth.Provider>
    </View>
  );
}

/** One card's place in the grid; `s` is its width in twelfths on a wide screen. */
export function Span({ s = 12, children }: { s?: SpanSize; children: ReactNode }) {
  const width = useContext(GridWidth);
  return <View style={{ width: spanWidth(s, width), flexDirection: 'column' }}>{children}</View>;
}
