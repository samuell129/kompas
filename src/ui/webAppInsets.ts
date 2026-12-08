// Workaround for WebKit bug 301994 (iOS 26.1+, reopened, no fix as of 2026-12): in an iPhone Home
// Screen app, env(safe-area-inset-*) reports 0. iOS then draws its own status-bar strip (with a frost
// that spills ~20 pt below it) above the page, and the page runs down onto the home indicator.
// When that happens, add the room iOS would have reported. Safari tabs and the PC are unaffected.
import { useContext } from 'react';
import { Platform, useWindowDimensions } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

export interface WebAppEnv {
  ios: boolean;
  standalone: boolean;
  screenHeight: number;
  innerHeight: number;
  envTop: number;
  envBottom: number;
}

const HOME_INDICATOR = 34; // every Face ID iPhone, portrait
const FROST = 20; // the system's status-bar frost below its strip
const FACE_ID_MIN_SCREEN = 812; // iPhone X and later; Home-button iPhones are shorter

/** Extra room to add: `top` below the status-bar strip, `bottom` as the minimum bottom inset. */
export function webAppInsets(e: WebAppEnv): { top: number; bottom: number } {
  if (!e.ios || !e.standalone) return { top: 0, bottom: 0 };
  const systemStrip = e.screenHeight - e.innerHeight > 0;
  return {
    top: e.envTop === 0 && systemStrip ? FROST : 0,
    bottom: e.envBottom === 0 && e.screenHeight >= FACE_ID_MIN_SCREEN ? HOME_INDICATOR : 0,
  };
}

/** The workaround's extra room for the current window (zero everywhere but the affected iPhone app). */
export function useWebAppInsets(): { top: number; bottom: number } {
  const insets = useContext(SafeAreaInsetsContext) ?? { top: 0, bottom: 0 }; // no provider in tests
  useWindowDimensions(); // re-read after rotation and resize
  if (Platform.OS !== 'web' || typeof window === 'undefined') return { top: 0, bottom: 0 };
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return webAppInsets({
    ios: /iPhone|iPod/.test(nav.userAgent),
    standalone: nav.standalone === true || window.matchMedia?.('(display-mode: standalone)').matches === true,
    screenHeight: window.screen.height,
    innerHeight: window.innerHeight,
    envTop: insets.top,
    envBottom: insets.bottom,
  });
}
