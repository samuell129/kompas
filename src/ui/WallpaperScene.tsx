import type { ReactNode } from 'react';
import { View } from 'react-native';
import { useTheme } from './appearance';
import { Wallpaper } from './Wallpaper';

/**
 * One screen on its own wallpaper. Navigators keep other screens mounted behind the visible one
 * (inactive tabs, the screen under a pushed one), so each screen covers them with its own copy.
 * The picture is decoded once and shared; on the PC every copy is pinned to the window, so they line up.
 */
export function WallpaperScene({ children }: { children: ReactNode }) {
  const t = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: t.wall.color }}>
      <Wallpaper />
      {children}
    </View>
  );
}
