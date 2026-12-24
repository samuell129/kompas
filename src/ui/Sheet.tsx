// The PC page (Apple redesign, 24 Dec 2026): a white sheet beside the menu strip. Cards on it lose their box
// (glass.tsx) and the wallpaper's colours become the card's (sheetTheme). `Split` puts a list and the open thing side by side.
import { createContext, useCallback, useContext, useLayoutEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { OnSheetContext, useTheme } from './appearance';
import { OnCard } from './glass';
import { PageBarProvider } from './PageScroll';
import { useStretched } from './pageWidth';
import { SelectedContext } from './selected';
import { PillSlot } from './TitleRow';
import { PaneContext, RoomContext, usePane, useRealWindowSize } from './useWindowSize';

/** From this width there is room for two columns; below it a list opens its things as pages. */
export const SPLIT_MIN = 1000;
/** The strip (120) and the sheet's margin on the right. */
export const AROUND = 134;
/** A list (392) and its content (824). Without Stretch the sheet is not wider (owner, 24 Dec 2026). */
export const SHEET_MAX = 1216;

export const listWidth = (window: number) => Math.round(Math.min(392, Math.max(320, window * 0.27)));

/** Whether a list opens its things beside itself. */
export const useSplit = () => useRealWindowSize().width >= SPLIT_MIN;

const WideSlot = createContext<(() => () => void) | null>(null);

/** For a page that needs the whole window (the calendar's month). */
export function useWideSheet(on = true) {
  const claim = useContext(WideSlot);
  useLayoutEffect(() => (on ? claim?.() : undefined), [claim, on]);
}

export function Sheet({ children }: { children: ReactNode }) {
  const t = useTheme();
  const stretched = useStretched();
  const [claimed, setClaimed] = useState(false);
  const claim = useCallback(() => {
    setClaimed(true);
    return () => setClaimed(false);
  }, []);
  const whole = stretched || claimed;
  return (
    <View testID="sheet-room" style={styles.room}>
      <View
        testID="sheet"
        style={[styles.sheet, !whole && styles.fit, { backgroundColor: t.solidCard, borderColor: t.solid ? t.line : t.edge }]}
      >
        <WideSlot.Provider value={claim}>
          <RoomContext.Provider value={whole ? null : SHEET_MAX + AROUND}>
            <OnSheetContext.Provider value>
              <OnCard>{children}</OnCard>
            </OnSheetContext.Provider>
          </RoomContext.Provider>
        </WideSlot.Provider>
      </View>
    </View>
  );
}

/** What opens over the page (a dialog, a menu in the window) is not on the sheet and not in its column. */
export function OffSheet({ children }: { children: ReactNode }) {
  return (
    <OnSheetContext.Provider value={false}>
      <RoomContext.Provider value={null}>
        <PaneContext.Provider value={null}>{children}</PaneContext.Provider>
      </RoomContext.Provider>
    </OnSheetContext.Provider>
  );
}

/** The frame gives the whole sheet to a page that has columns of its own: no title row, no strip kept free. */
export const BleedSlot = createContext<(() => () => void) | null>(null);

export function useBleed(on = true) {
  const claim = useContext(BleedSlot);
  useLayoutEffect(() => (on ? claim?.() : undefined), [claim, on]);
}

/** One column: `title` pages inside it lay themselves out for its width. */
export function Column({ kind, width, children }: { kind: 'list' | 'detail'; width: number; children: ReactNode }) {
  return (
    <PaneContext.Provider value={{ kind, width }}>
      <PageBarProvider value={null}>{children}</PageBarProvider>
    </PaneContext.Provider>
  );
}

export function Split({ list, detail, selected }: { list: ReactNode; detail: ReactNode; selected?: string | null }) {
  const t = useTheme();
  const { width } = useRealWindowSize();
  const room = useContext(RoomContext) ?? width;
  const nested = usePane();
  useBleed(!nested);
  const left = listWidth(width);
  return (
    <View testID="split" style={styles.split}>
      <View testID="split-list" style={{ width: left }}>
        <SelectedContext.Provider value={selected ?? null}>
          <Column kind="list" width={left}>
            {list}
          </Column>
        </SelectedContext.Provider>
      </View>
      <View testID="split-detail" style={[styles.detail, { borderLeftColor: t.line }]}>
        <PillSlot.Provider value={null}>
          <Column kind="detail" width={Math.min(width, room) - AROUND - left}>
            {detail}
          </Column>
        </PillSlot.Provider>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  room: { flex: 1, minWidth: 0, flexDirection: 'row', justifyContent: 'center' },
  fit: { maxWidth: SHEET_MAX },
  sheet: {
    flex: 1,
    minWidth: 0,
    marginVertical: 14,
    marginRight: 14,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  split: { flex: 1, flexDirection: 'row' },
  detail: { flex: 1, minWidth: 0, borderLeftWidth: 1 },
});
