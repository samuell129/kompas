// A tab's page: its own wallpaper, the safe area, and the large title on the wallpaper
// (34/700, −3 %, in the wallpaper's title colour), with an optional line above it (Inbox's date).
import { useCallback, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { SIDEBAR_MIN_WIDTH } from './GlassTabBar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from './appearance';
import { BackPill } from './BackPill';
import { WallpaperScene } from './WallpaperScene';
import { useWebAppInsets } from './webAppInsets';
import { PillSlot } from './TitleRow';
import { MENU_GUTTER, PageMenu } from './PageMenu';
import { PAGE_MAX } from './pageWidth';

/** `header` replaces the title block (Home draws its own greeting, clock and buttons). */
export function TabScreen({
  title,
  kicker,
  header,
  back,
  children,
}: {
  title?: string;
  kicker?: string;
  header?: ReactNode;
  /** On the phone, a "‹ Home" button above the title (for screens not in the phone's tab bar). */
  back?: boolean;
  children: ReactNode;
}) {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const extra = useWebAppInsets();
  const showBack = !!back && width < SIDEBAR_MIN_WIDTH;
  // A custom header can place the pill beside its title (TitleRow); then it needs no row above.
  const [claimed, setClaimed] = useState(false);
  const claim = useCallback(() => setClaimed(true), []);
  return (
    <WallpaperScene>
      <SafeAreaView edges={['top', 'left', 'right']} style={[styles.fill, width >= SIDEBAR_MIN_WIDTH && { paddingRight: MENU_GUTTER }]}>
        <View
          style={[
            styles.head,
            { paddingTop: Platform.OS === 'web' ? 18 + extra.top : 8 },
            width >= SIDEBAR_MIN_WIDTH && { paddingRight: 16 },
          ]}
        >
          {showBack && header && !claimed ? <HomeButton /> : null}
          <PillSlot.Provider value={showBack && header ? { pill: <HomeButton />, claim } : null}>
            {header ?? (
              <>
                {kicker ? <Text style={[styles.kicker, { color: t.onWall2 }]}>{kicker}</Text> : null}
                <View style={styles.titleRow}>
                  {showBack ? <HomeButton /> : null}
                  <Text accessibilityRole="header" style={[t.type.largeTitle, { color: t.onWall, flexShrink: 1 }]}>
                    {title}
                  </Text>
                </View>
              </>
            )}
          </PillSlot.Provider>
        </View>
        {children}
        {width >= SIDEBAR_MIN_WIDTH && <PageMenu />}
      </SafeAreaView>
    </WallpaperScene>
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
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  fill: { flex: 1 },
  head: { paddingHorizontal: 16, paddingBottom: 8, gap: 2, maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center' },
  kicker: { fontSize: 15, fontWeight: '600' },
});
