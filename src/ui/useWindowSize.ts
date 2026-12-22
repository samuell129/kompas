// The window in the page's own pixels. On the web the Text size setting is CSS zoom (textSize.ts): at 150 %
// a 1440 px window has room for only 960, which the plain useWindowDimensions does not know. Pages choose
// their columns, and menus their place, from this.
import { Platform, useWindowDimensions } from 'react-native';
import { textSize, useTextSize } from './textSize';

const zoomOf = (percent: number) => (Platform.OS === 'web' ? percent / 100 : 1);

/** How much the page is zoomed: positions measured in the window (a pointer, a rectangle) are this many times too big. */
export const pageZoom = () => zoomOf(textSize());

export function useWindowSize() {
  const win = useWindowDimensions();
  const zoom = zoomOf(useTextSize());
  return zoom === 1 ? win : { ...win, width: win.width / zoom, height: win.height / zoom };
}
