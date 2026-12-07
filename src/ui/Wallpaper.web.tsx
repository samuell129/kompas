// PC (web): the wallpaper as a CSS background pinned to the window (background-attachment: fixed), so every
// copy (behind the sidebar, behind each screen) lines up into one picture. No fade: CSS cannot fade between
// two background images.
import { Asset } from 'expo-asset';
import { useWindowDimensions } from 'react-native';
import { useTheme } from './appearance';
import type { BuiltInWallId } from './theme';
import { WALL_IMAGES } from './wallImages';

export function Wallpaper() {
  const t = useTheme();
  const { width, height } = useWindowDimensions();
  const w = t.wall;
  let url: string | null = null;
  if (w.image) {
    if (w.uri) url = w.uri;
    else {
      const pair = WALL_IMAGES[w.id as BuiltInWallId];
      if (pair) url = Asset.fromModule(width > height ? pair.pc : pair.phone).uri;
    }
  }
  return (
    <div
      aria-hidden
      style={{
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
        backgroundColor: w.color,
        backgroundImage: url ? `url("${url}")` : undefined,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundAttachment: 'fixed',
      }}>
      {url && w.scrim && <div style={{ position: 'absolute', inset: 0, background: w.scrim }} />}
    </div>
  );
}
