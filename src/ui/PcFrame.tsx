// A pushed screen on its wallpaper. Web: no header strip. A floating glass back pill ("‹ Tasks") sits over
// the wallpaper instead; on wide PC windows the sidebar stays beside the screen (lit on its section), and
// pages with their own big title need no pill there. Alt+← and the mouse's back button still go back.
import { router, useRootNavigationState, type Href } from 'expo-router';
import { useCallback, useState, type ReactNode } from 'react';
import { Platform, Text, View } from 'react-native';
import { useWindowSize } from './useWindowSize';
import { useTheme } from './appearance';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BackPill } from './BackPill';
import { PhoneBar, SIDEBAR_MIN_WIDTH, ShowSidebar, Sidebar } from './GlassTabBar';
import {
  PHONE_ITEMS,
  SCREEN_TITLES,
  SIDEBAR_ITEMS,
  backSection,
  backTitle,
  freshBack,
  ownTitleBack,
  frameTitle,
  hasOwnTitle,
  isCollectionHub,
  phoneTabFor,
  sidebarTabFor,
  stackHolding,
  tabHref,
  type NavState,
} from './sidebarRules';
import { useSidebarHidden } from './useGlobalShortcuts';
import { WallpaperScene } from './WallpaperScene';
import { useWebAppInsets } from './webAppInsets';
import { PillSlot } from './TitleRow';
import { MENU_GUTTER, PageMenu } from './PageMenu';
import { PageBarProvider, usePageBar } from './PageScroll';
import { BleedSlot, Sheet } from './Sheet';
import { PAGE_MAX } from './pageWidth';
import { PageActionsScope } from './pageActions';
import { PhonePageMenu } from './PhonePageMenu';
import { PhoneTopSlot, usePhonePage } from './phoneTop';

type Nav = { canGoBack: () => boolean; goBack: () => void };

const focusedTab = (s: NavState | undefined) => s?.routes[s.index ?? 0]?.name;
/** The tab that was really shown: the tabs the router puts under a freshly opened page carry no path yet. */
const shownTab = (s: NavState | undefined) => {
  const r = s?.routes[s.index ?? 0] as { name: string; path?: string } | undefined;
  return r?.path ? r.name : undefined;
};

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
  const { width } = useWindowSize();
  const hidden = useSidebarHidden();
  const extra = useWebAppInsets();
  const root = useRootNavigationState() as NavState | undefined;
  // A page whose title row holds the pill (TitleRow) claims it; the pill then needs no row of its own.
  const [claimed, setClaimed] = useState(false);
  const claim = useCallback(() => {
    setClaimed(true);
    return () => setClaimed(false);
  }, []);

  // A page with columns of its own (Split) takes the whole sheet.
  const [bleed, setBleed] = useState(false);
  const claimAll = useCallback(() => {
    setBleed(true);
    return () => setBleed(false);
  }, []);

  const wide = width >= SIDEBAR_MIN_WIDTH;
  const routes = stackHolding(root, routeKey)?.routes ?? [];
  const at = routes.findIndex((r) => r.key === routeKey);
  const prev = at > 0 ? routes[at - 1] : undefined;
  const tabsState = routes.find((r) => r.name === '(tabs)')?.state;
  const lit = sidebarTabFor(screen, focusedTab(tabsState), routes[at]?.params);
  const prevInfo = prev && { name: prev.name, tab: shownTab(prev.state), params: prev.params };
  const section = backSection(screen, lit);
  const back = () => (navigation.canGoBack() && !freshBack(prevInfo) ? navigation.goBack() : router.navigate(tabHref(section) as Href));
  const title = frameTitle(screen);
  // Hubs and lists keep the phone's bar (owner, 23 Dec); Personal and Work are in it, so they need no way back.
  const tab = wide ? null : phoneTabFor(screen, routes[at]?.params, prev?.name);
  const phoneTab = !wide && PHONE_ITEMS.some((x) => x.name === screen);
  const pill =
    (wide && hasOwnTitle(screen) && !ownTitleBack(prevInfo)) || phoneTab || isCollectionHub(screen, routes[at]?.params) ? null : (
      <BackPill label={backTitle(prevInfo, section)} onPress={back} />
    );
  const heading = title && <FrameTitle>{title}</FrameTitle>;
  const phone = usePhonePage(!!pill);
  const top = usePageBar({ wide, pill, name: SCREEN_TITLES[screen] ?? '', lead: heading });
  if (Platform.OS !== 'web') return <WallpaperScene>{children}</WallpaperScene>;
  const page = (
    <SafeAreaView
      role="main"
      testID="page"
      edges={wide ? [] : top.attached ? ['left'] : ['top', 'left']}
      style={{
        flex: 1,
        minWidth: 0,
        paddingTop: top.attached ? 0 : extra.top,
        paddingRight: wide && !top.attached && !bleed ? MENU_GUTTER : 0,
      }}
    >
      {(pill || title) && !claimed && !top.attached && (
        <View
          // The pill on the first row, the title under it (owner, 20 Dec).
          style={{
            flexDirection: 'column',
            alignItems: 'flex-start',
            gap: 10,
            paddingTop: wide ? 16 : 8,
            paddingHorizontal: wide ? 16 : 14,
            maxWidth: PAGE_MAX,
            width: '100%',
            alignSelf: 'center',
          }}
        >
          {pill}
          {heading}
        </View>
      )}
      <PageBarProvider value={top.slot}>
        <PillSlot.Provider value={pill && !top.attached ? { pill, claim } : null}>
          <BleedSlot.Provider value={claimAll}>
            <View style={{ flex: 1 }}>
              {children}
              {top.bar}
            </View>
          </BleedSlot.Provider>
        </PillSlot.Provider>
      </PageBarProvider>
      {wide && <PageMenu />}
    </SafeAreaView>
  );
  const nav = (list: readonly { name: string; title: string }[], on: string) =>
    list.map(({ name, title }) => ({
      key: name,
      name,
      label: title,
      focused: name === on,
      onPress: () => router.navigate(tabHref(name) as Href),
    }));
  if (!wide)
    return (
      <WallpaperScene>
        <PageActionsScope>
          <PhoneTopSlot.Provider value={tab ? phone.slot : null}>{page}</PhoneTopSlot.Provider>
          {!tab && <PhonePageMenu top={top.rowTop} />}
        </PageActionsScope>
        {tab && <PhoneBar items={nav(PHONE_ITEMS, tab)} made={phone.made} />}
      </WallpaperScene>
    );

  const items = nav(SIDEBAR_ITEMS, lit);
  return (
    <WallpaperScene>
      <View style={{ flex: 1, flexDirection: 'row' }}>
        {hidden ? <ShowSidebar /> : <Sidebar items={items} />}
        <PageActionsScope>
          <Sheet>{page}</Sheet>
        </PageActionsScope>
      </View>
    </WallpaperScene>
  );
}

function FrameTitle({ children }: { children: string }) {
  const t = useTheme();
  return (
    <Text accessibilityRole="header" numberOfLines={1} style={[t.type.largeTitle, { color: t.onWall, flexShrink: 1 }]}>
      {children}
    </Text>
  );
}
