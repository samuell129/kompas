import { useEffect } from 'react';
import { Platform } from 'react-native';

/**
 * PC: keep the browser's own colours in step with the wallpaper — the address bar / installed-app title bar
 * (theme-color), the page behind the app (no white flash on resize or overscroll) and the scrollbars.
 * index.html sets the light/dark defaults before the app loads; this follows the user's own choice.
 */
export function useBrowserChrome(color: string, dark: boolean) {
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    document.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
      m.setAttribute('content', color);
      m.removeAttribute('media'); // the app's choice wins over the system light/dark guess
    });
    const root = document.documentElement;
    root.style.backgroundColor = color;
    root.style.colorScheme = dark ? 'dark' : 'light';
  }, [color, dark]);
}
