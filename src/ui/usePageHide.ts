// Runs `onHide` when the app goes to the background (iPhone, Expo Go) or the page is hidden or
// closed (web), so typed text still waiting to be saved is written before the app can be killed.
import { useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';

export function usePageHide(onHide: () => void): void {
  const latest = useRef(onHide);
  useEffect(() => {
    latest.current = onHide;
  });

  useEffect(() => {
    const go = () => latest.current();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'inactive' || state === 'background') go();
    });
    const web = Platform.OS === 'web' && typeof window !== 'undefined';
    const onVis = () => {
      if (document.visibilityState === 'hidden') go();
    };
    if (web) {
      window.addEventListener('pagehide', go);
      document.addEventListener('visibilitychange', onVis);
    }
    return () => {
      sub.remove();
      if (web) {
        window.removeEventListener('pagehide', go);
        document.removeEventListener('visibilitychange', onVis);
      }
    };
  }, []);
}
