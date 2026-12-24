// The phone's filters in one row that swipes sideways, out to the screen's edges (A3 Gallery, step 5).
// A row that scrolls cuts off whatever hangs out of it, so an open Dropdown asks it for room below; the
// room is taken back by a negative margin and the page under it does not move.
import { createContext, useContext, useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Platform, ScrollView, StyleSheet } from 'react-native';
import { pageZoom } from './useWindowSize';
import { NOT_PRINTED } from './paper';

const Room = createContext<((height: number) => void) | null>(null);

/** An open list of this height hangs under its pill (0: closed). Does nothing outside a strip. */
export function useStripRoom(height: number) {
  const ask = useContext(Room);
  useEffect(() => {
    if (!ask || !height) return;
    ask(height);
    return () => ask(0);
  }, [ask, height]);
}

export function FilterStrip({
  children,
  chosen,
  edge = 16,
}: {
  children: ReactNode;
  /** Changes with the chosen pill, which then moves into view (a link can choose one that is off the screen). */
  chosen?: string;
  /** The page's side padding. */
  edge?: number;
}) {
  const [room, setRoom] = useState(0);
  const strip = useRef<ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const row = strip.current?.getScrollableNode?.() as HTMLElement | undefined;
    const pill = row?.querySelector?.<HTMLElement>('[aria-pressed="true"]');
    if (!row || !pill) return;
    const [r, p] = [row.getBoundingClientRect(), pill.getBoundingClientRect()];
    // Boxes are in window pixels, scrollLeft in the page's own (Text size zooms the page).
    if (p.right > r.right - edge) row.scrollLeft += (p.right - r.right) / pageZoom() + edge * 2;
    else if (p.left < r.left) row.scrollLeft -= (r.left - p.left) / pageZoom() + edge;
  }, [chosen, edge]);
  return (
    <Room.Provider value={setRoom}>
      <ScrollView
        ref={strip}
        testID="filter-strip"
        {...NOT_PRINTED}
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        style={[styles.strip, { marginHorizontal: -edge, marginBottom: -PAD - room }]}
        contentContainerStyle={[styles.row, { paddingHorizontal: edge, paddingBottom: PAD + room }]}
      >
        {children}
      </ScrollView>
    </Room.Provider>
  );
}

/** Keeps a pill's shadow, focus ring and tap area (44 px round a pill of 32) from being cut. */
const PAD = 6;

const styles = StyleSheet.create({
  strip: { flexGrow: 0, zIndex: 20, marginTop: -PAD },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingTop: PAD },
});
