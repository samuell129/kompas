// A tab's page: its own wallpaper, the safe area, and the large title on the wallpaper
// (34/700, −3 %, in the wallpaper's title colour), with an optional line above it (Inbox's date).
import { useCallback, useState, type ComponentProps, type ReactNode } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { useWindowSize } from './useWindowSize';
import { useRouter } from 'expo-router';
import { SIDEBAR_MIN_WIDTH } from './GlassTabBar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from './appearance';
import { BackPill } from './BackPill';
import { WallpaperScene } from './WallpaperScene';
import { useWebAppInsets } from './webAppInsets';
import { TitlePicture } from './PageHeader';
import { PillSlot } from './TitleRow';
import { PageActionsScope } from './pageActions';
import { MENU_GUTTER, PageMenu } from './PageMenu';
import { BleedSlot, Sheet } from './Sheet';
import { PAGE_MAX } from './pageWidth';
import { PageBarProvider, usePageBar } from './PageScroll';

/** `header` replaces the title block (Home draws its own greeting, clock and buttons); null: the page draws its own.
 *  `title` then names the page in the top bar. `wall`: on the PC the page stays on the wallpaper, not on the white sheet. */
export function TabScreen(props: {
  title?: string;
  /** A home picture beside the title. */
  picture?: string;
  kicker?: string;
  header?: ReactNode;
  /** On the phone, a "‹ Home" button above the title (for screens not in the phone's tab bar). */
  back?: boolean;
  wall?: boolean;
  children: ReactNode;
}) {
  const wide = useWindowSize().width >= SIDEBAR_MIN_WIDTH;
  const page = <TabPage {...props} wide={wide} />;
  return (
    <WallpaperScene>
      <PageActionsScope>{wide && !props.wall && Platform.OS === 'web' ? <Sheet>{page}</Sheet> : page}</PageActionsScope>
    </WallpaperScene>
  );
}

function TabPage({ title, picture, kicker, header, back, children, wide }: ComponentProps<typeof TabScreen> & { wide: boolean }) {
  const t = useTheme();
  const extra = useWebAppInsets();
  const showBack = !!back && !wide;
  // A custom header can place the pill beside its title (TitleRow); then it needs no row above.
  const [claimed, setClaimed] = useState(false);
  const claim = useCallback(() => {
    setClaimed(true);
    return () => setClaimed(false);
  }, []);
  // A page with columns of its own (Split) takes the whole sheet and draws its title in one of them.
  const [bleed, setBleed] = useState(false);
  const claimAll = useCallback(() => {
    setBleed(true);
    return () => setBleed(false);
  }, []);
  const heading =
    header !== undefined ? (
      header
    ) : (
      <>
        {kicker ? <Text style={[styles.kicker, { color: t.onWall2 }]}>{kicker}</Text> : null}
        <View style={picture ? styles.titled : undefined}>
          {picture ? <TitlePicture picture={picture} /> : null}
          <Text accessibilityRole="header" style={[t.type.largeTitle, { color: t.onWall, flexShrink: 1 }]}>
            {title}
          </Text>
        </View>
      </>
    );
  const top = usePageBar({
    wide,
    pill: showBack ? <HomeButton /> : null,
    name: title ?? '',
    lead: heading ? <View style={styles.lead}>{heading}</View> : null,
  });
  return (
    <SafeAreaView
      role="main"
      edges={top.attached ? ['left', 'right'] : ['top', 'left', 'right']}
      style={[styles.fill, wide && !top.attached && !bleed && { paddingRight: MENU_GUTTER }]}
    >
      {!top.attached && !bleed && (
        <View style={[styles.head, { paddingTop: Platform.OS === 'web' ? 18 + extra.top : 8 }, wide && { paddingRight: 16 }]}>
          {/* The button on the first row, the title under it (owner, 20 Dec). */}
          {showBack && !claimed ? (
            <View style={{ paddingBottom: 8 }}>
              <HomeButton />
            </View>
          ) : null}
          <PillSlot.Provider value={showBack && header ? { pill: <HomeButton />, claim } : null}>{heading}</PillSlot.Provider>
        </View>
      )}
      <PageBarProvider value={top.slot}>
        <BleedSlot.Provider value={claimAll}>
          <View style={styles.fill}>
            {children}
            {top.bar}
          </View>
        </BleedSlot.Provider>
      </PageBarProvider>
      {wide && <PageMenu />}
    </SafeAreaView>
  );
}

function HomeButton() {
  const router = useRouter();
  return (
    <View>
      <BackPill label="Home" onPress={() => router.navigate('/')} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  head: { paddingHorizontal: 16, paddingBottom: 8, gap: 2, maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center' },
  // Over the page: a menu in the header hangs down over it.
  lead: { gap: 2, paddingBottom: 8, zIndex: 1 },
  titled: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  kicker: { fontSize: 15, fontWeight: '600' },
});
