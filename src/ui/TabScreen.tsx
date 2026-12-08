// A tab's page: its own wallpaper, the safe area, and the large title on the wallpaper
// (34/700, −3 %, in the wallpaper's title colour), with an optional line above it (Inbox's date).
import type { ReactNode } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from './appearance';
import { WallpaperScene } from './WallpaperScene';
import { useWebAppInsets } from './webAppInsets';

/** `header` replaces the title block (Home draws its own greeting, clock and buttons). */
export function TabScreen({
  title,
  kicker,
  header,
  children,
}: {
  title?: string;
  kicker?: string;
  header?: ReactNode;
  children: ReactNode;
}) {
  const t = useTheme();
  const extra = useWebAppInsets();
  return (
    <WallpaperScene>
      <SafeAreaView edges={['top', 'left', 'right']} style={styles.fill}>
        <View style={[styles.head, { paddingTop: Platform.OS === 'web' ? 18 + extra.top : 8 }]}>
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

const styles = StyleSheet.create({
  fill: { flex: 1 },
  head: { paddingHorizontal: 16, paddingBottom: 8, gap: 2 },
  kicker: { fontSize: 15, fontWeight: '600' },
});
