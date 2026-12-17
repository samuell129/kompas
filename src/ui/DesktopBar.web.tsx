// The PC app's top bar (draft C, docs/mockups/window-bar.png, owner's pick 17 Dec 2026): an empty strip in
// Kompas's own colours (the wallpaper shows through) that moves the window like a title bar. The PC app
// (desktop/main.js) hides Windows' own bar and draws just its minimize, maximize and close buttons on the
// right, in the colour given here. Only in a PC app new enough to draw them (the bridge has `window`).
import { useEffect, useRef, type ComponentRef } from 'react';
import { View } from 'react-native';
import { desktopBridge } from '../auth/desktopAuth';

export const DESKTOP_BAR_HEIGHT = 32;

export function hasDesktopBar(): boolean {
  return !!desktopBridge()?.window;
}

export function DesktopBar({ ink }: { ink: string }) {
  const ref = useRef<ComponentRef<typeof View>>(null);
  const bar = hasDesktopBar();
  useEffect(() => {
    if (bar) desktopBridge()?.window?.setTitleBar(ink);
  }, [bar, ink]);
  useEffect(() => {
    // Dragging the strip moves the window; double-click maximizes (Chromium's app regions).
    (ref.current as unknown as HTMLElement | null)?.style?.setProperty('-webkit-app-region', 'drag');
  }, [bar]);
  if (!bar) return null;
  return <View ref={ref} testID="desktop-bar" style={{ height: DESKTOP_BAR_HEIGHT, flexShrink: 0 }} />;
}
