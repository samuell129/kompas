// Pre-rendered built-in wallpapers (scripts/render-walls.mjs). Only the one in use is loaded.
import type { BuiltInWallId } from './theme';

// require() of an image gives the bundler's asset id (a number).
type Pair = { phone: number; pc: number };

export const WALL_IMAGES: Partial<Record<BuiltInWallId, Pair>> = {
  dawn: { phone: require('../../assets/walls/dawn-phone.webp'), pc: require('../../assets/walls/dawn-pc.webp') },
  studio: { phone: require('../../assets/walls/studio-phone.webp'), pc: require('../../assets/walls/studio-pc.webp') },
  night: { phone: require('../../assets/walls/night-phone.webp'), pc: require('../../assets/walls/night-pc.webp') },
  graphite: { phone: require('../../assets/walls/graphite-phone.webp'), pc: require('../../assets/walls/graphite-pc.webp') },
};
