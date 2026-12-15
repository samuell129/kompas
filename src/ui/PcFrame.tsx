// A pushed screen on its wallpaper. On wide PC windows the sidebar stays beside it (lit on the screen's
// section), so moving around never depends on a back arrow; Alt+← and the mouse's back button still go back.
import { router, useRootNavigationState, type Href } from 'expo-router';
import type { ReactNode } from 'react';
import { Platform, View, useWindowDimensions } from 'react-native';
import { SIDEBAR_MIN_WIDTH, ShowSidebar, Sidebar } from './GlassTabBar';
import { SIDEBAR_TABS, sidebarTabFor, tabHref } from './sidebarRules';
import { useSidebarHidden } from './useGlobalShortcuts';
import { WallpaperScene } from './WallpaperScene';

type NavState = { index?: number; routes: { name: string; state?: NavState }[] };

export function PcFrame({ screen, children }: { screen: string; children: ReactNode }) {
  const { width } = useWindowDimensions();
  const hidden = useSidebarHidden();
  const root = useRootNavigationState() as NavState | undefined;
  if (Platform.OS !== 'web' || width < SIDEBAR_MIN_WIDTH) return <WallpaperScene>{children}</WallpaperScene>;

  const tabs = root?.routes.find((r) => r.name === '(tabs)')?.state;
  const lit = sidebarTabFor(screen, tabs?.routes[tabs.index ?? 0]?.name);
  const items = SIDEBAR_TABS.map(({ name, title }) => ({
    key: name,
    name,
    label: title,
    focused: name === lit,
    onPress: () => router.navigate(tabHref(name) as Href),
  }));
  return (
    <WallpaperScene>
      <View style={{ flex: 1, flexDirection: 'row' }}>
        {hidden ? <ShowSidebar /> : <Sidebar items={items} />}
        <View style={{ flex: 1, minWidth: 0 }}>{children}</View>
      </View>
    </WallpaperScene>
  );
}
