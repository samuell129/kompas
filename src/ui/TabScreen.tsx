// A tab's page: its own wallpaper, the safe area, and the large title on the wallpaper
// (34/700, −3 %, in the wallpaper's title colour), with an optional line above it (Inbox's date).
import type { ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { SIDEBAR_MIN_WIDTH } from './GlassTabBar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from './appearance';
import { WallpaperScene } from './WallpaperScene';
import { useWebAppInsets } from './webAppInsets';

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
  return (
    <WallpaperScene>
      <SafeAreaView edges={['top', 'left', 'right']} style={styles.fill}>
        <View style={[styles.head, { paddingTop: Platform.OS === 'web' ? 18 + extra.top : 8 }]}>
          {back && width < SIDEBAR_MIN_WIDTH ? <HomeButton /> : null}
          {header ?? (
            <>
              {kicker ? <Text style={[styles.kicker, { color: t.onWall2 }]}>{kicker}</Text> : null}
              <Text accessibilityRole="header" style={[t.type.largeTitle, { color: t.onWall }]}>
                {title}
              </Text>
            </>
          )}
        </View>
        {children}
      </SafeAreaView>
    </WallpaperScene>
  );
}

function HomeButton() {
  const t = useTheme();
  const router = useRouter();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Home"
      hitSlop={8}
      onPress={() => router.navigate('/')}
      style={({ pressed }) => [styles.back, pressed && { opacity: 0.6 }]}>
      <Text style={[styles.backText, { color: t.link }]}>‹ Home</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  back: { alignSelf: 'flex-start', paddingVertical: 4, marginBottom: 2 },
  backText: { fontSize: 17, fontWeight: '500' },
  fill: { flex: 1 },
  head: { paddingHorizontal: 16, paddingBottom: 8, gap: 2 },
  kicker: { fontSize: 15, fontWeight: '600' },
});
