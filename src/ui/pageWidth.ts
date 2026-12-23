// One width for every page: content and its title sit in a centred 1400 px column (as on Home and the
// daily note). "Stretch to full width" (the page menu, top right) lifts the limit on this device.
// On the web the limit is a CSS variable, so flipping it needs no re-render of every page.
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import { deviceStorage } from './deviceStorage';

export const PAGE_WIDTH = 1400;
/** A page's padding on each side: a title drawn without the content's padding uses PAGE_INNER. */
const PAD = 16;
const KEY = 'kompas.stretch';
const web = Platform.OS === 'web';

// react-native-web passes a string maxWidth straight to CSS; the type only knows numbers and percents.
/** maxWidth for a page's column (content or title row, both with 16 px padding). */
export const PAGE_MAX = (web ? `var(--kompas-page, ${PAGE_WIDTH}px)` : PAGE_WIDTH) as number;
/** maxWidth for a title column that sits inside a padded header (Home's greeting). */
export const PAGE_INNER = (web ? `var(--kompas-page-inner, ${PAGE_WIDTH - 2 * PAD}px)` : PAGE_WIDTH - 2 * PAD) as number;

let stretched = deviceStorage.get(KEY) === '1';
const listeners = new Set<() => void>();

function apply() {
  if (!web || typeof document === 'undefined') return;
  const s = document.documentElement.style;
  s.setProperty('--kompas-column', stretched ? 'none' : '824px');
  s.setProperty('--kompas-page', stretched ? 'none' : `${PAGE_WIDTH}px`);
  s.setProperty('--kompas-page-inner', stretched ? 'none' : `${PAGE_WIDTH - 2 * PAD}px`);
}
apply();

export function setStretched(next: boolean) {
  stretched = next;
  deviceStorage.set(KEY, next ? '1' : null);
  apply();
  listeners.forEach((l) => l());
}

export function useStretched(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => stretched,
    () => stretched,
  );
}
