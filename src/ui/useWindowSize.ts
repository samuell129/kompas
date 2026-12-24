// The window in the page's own pixels. On the web the Text size setting is CSS zoom (textSize.ts): at 150 %
// a 1440 px window has room for only 960, which the plain useWindowDimensions does not know. Pages choose
// their columns, and menus their place, from this.
import { createContext, useContext } from 'react';
import { Platform, useWindowDimensions } from 'react-native';
import { textSize, useTextSize } from './textSize';

const zoomOf = (percent: number) => (Platform.OS === 'web' ? percent / 100 : 1);

/** How much the page is zoomed: positions measured in the window (a pointer, a rectangle) are this many times too big. */
export const pageZoom = () => zoomOf(textSize());

/** A column of the PC's sheet (Split): what is in it takes the column for its window. */
export interface Pane {
  kind: 'list' | 'detail';
  width: number;
}
export const PaneContext = createContext<Pane | null>(null);
export const usePane = () => useContext(PaneContext);

/** The widest window a page on the PC's sheet lays itself out for: the sheet is not wider than its content. */
export const RoomContext = createContext<number | null>(null);

/** The page's room: the window (or what the sheet gives of it), or the column the page is in. */
export function useWindowSize() {
  const win = useRealWindowSize();
  const pane = usePane();
  const room = useContext(RoomContext);
  if (pane) return { ...win, width: pane.width };
  return room && room < win.width ? { ...win, width: room } : win;
}

/** The window itself, for menus and dialogs that are placed in it. */
export function useRealWindowSize() {
  const win = useWindowDimensions();
  const zoom = zoomOf(useTextSize());
  return zoom === 1 ? win : { ...win, width: win.width / zoom, height: win.height / zoom };
}
