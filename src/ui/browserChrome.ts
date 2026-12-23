import { useEffect } from 'react';
import { Platform } from 'react-native';

// Every scroll bar is thin (owner, 23 Dec 2026). A list that hides its bar says so in its own style.
if (Platform.OS === 'web' && typeof document !== 'undefined' && !document.getElementById('kompas-scroll')) {
  const style = document.createElement('style');
  style.id = 'kompas-scroll';
  style.textContent = ':where(*) { scrollbar-width: thin; }';
  document.head.appendChild(style);
}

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
    root.style.scrollbarColor = `${dark ? 'rgba(255,255,255,0.45)' : 'rgba(0,0,0,0.45)'} transparent`; // no track
  }, [color, dark]);
}
