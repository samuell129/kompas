import { Platform } from 'react-native';

/** A finger is the main pointer: the phone app, or the web app on a phone or tablet. */
export const TOUCH =
  Platform.OS !== 'web' || (typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia('(pointer: coarse)').matches);

/** A field's text size: at least 16 on a touch screen, or iPhone zooms the page into the field. */
export const fieldSize = (size: number) => (TOUCH ? Math.max(16, size) : size);
