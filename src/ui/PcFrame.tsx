// A pushed screen on its wallpaper. Web: no header strip. A floating glass back pill ("‹ Tasks") sits over
// the wallpaper instead; on wide PC windows the sidebar stays beside the screen (lit on its section), and
// pages with their own big title need no pill there. Alt+← and the mouse's back button still go back.
import { router, useRootNavigationState, type Href } from 'expo-router';
import type { ReactNode } from 'react';
import { Platform, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BackPill } from './BackPill';
import { SIDEBAR_MIN_WIDTH, ShowSidebar, Sidebar } from './GlassTabBar';
import { SIDEBAR_TABS, backTitle, hasOwnTitle, sidebarTabFor, stackHolding, tabHref, type NavState } from './sidebarRules';
import { useSidebarHidden } from './useGlobalShortcuts';
import { WallpaperScene } from './WallpaperScene';
import { useWebAppInsets } from './webAppInsets';

type Nav = { canGoBack: () => boolean; goBack: () => void };

const focusedTab = (s: NavState | undefined) => s?.routes[s.index ?? 0]?.name;

export function PcFrame({
  screen,
  routeKey,
  navigation,
  children,
}: {
  screen: string;
  routeKey: string;
  navigation: Nav;
  children: ReactNode;
}) {
  const { width } = useWindowDimensions();
  const hidden = useSidebarHidden();
  const extra = useWebAppInsets();
  const root = useRootNavigationState() as NavState | undefined;
  if (Platform.OS !== 'web') return <WallpaperScene>{children}</WallpaperScene>;

  const wide = width >= SIDEBAR_MIN_WIDTH;
  const routes = stackHolding(root, routeKey)?.routes ?? [];
  const at = routes.findIndex((r) => r.key === routeKey);
  const prev = at > 0 ? routes[at - 1] : undefined;
  const tabsState = routes.find((r) => r.name === '(tabs)')?.state;
  const lit = sidebarTabFor(screen, focusedTab(tabsState));
  const back = () => (navigation.canGoBack() ? navigation.goBack() : router.navigate(tabHref(lit) as Href));
  const pill =
    wide && hasOwnTitle(screen) ? null : (
      <SafeAreaView edges={wide ? [] : ['top', 'left']} style={{ paddingTop: (wide ? 16 : 8) + extra.top, paddingLeft: wide ? 24 : 14 }}>
        <BackPill label={backTitle(prev && { name: prev.name, tab: focusedTab(prev.state) })} onPress={back} />
      </SafeAreaView>
    );
  const page = (
    <View style={{ flex: 1, minWidth: 0 }}>
      {pill}
      <View style={{ flex: 1 }}>{children}</View>
    </View>
  );
  if (!wide) return <WallpaperScene>{page}</WallpaperScene>;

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
        {page}
      </View>
    </WallpaperScene>
  );
}
