// The chosen background, drawn behind each screen (see WallpaperScene). Built-ins use the pre-rendered WebP
// (phone size on narrow or tall windows, PC size on wide ones); a custom photo uses its own file.
import { Image } from 'expo-image';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useReducedMotion, useTheme } from './appearance';
import type { BuiltInWallId } from './theme';
import { WALL_IMAGES } from './wallImages';

export function Wallpaper() {
  const t = useTheme();
  const reduceMotion = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const w = t.wall;

  let source: { uri: string } | number | null = null;
  if (w.image) {
    if (w.uri) source = { uri: w.uri };
    else {
      const pair = WALL_IMAGES[w.id as BuiltInWallId];
      if (pair) source = width > height ? pair.pc : pair.phone;
    }
  }

  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: w.color }]}>
      {source && (
        <Image
          accessibilityLabel=""
          source={source}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={reduceMotion ? 0 : t.motion.wallFade}
          accessible={false}
        />
      )}
      {source && w.scrim && <View style={[StyleSheet.absoluteFill, { backgroundColor: w.scrim }]} />}
    </View>
  );
}
