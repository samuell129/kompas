// A tap on a reminder while Kompas is open: the service worker (public/push-sw.js) says which page, and Kompas goes there.
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { router, type Href } from 'expo-router';

export function useOpenFromReminder(): void {
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof navigator === 'undefined' || !navigator.serviceWorker) return;
    const go = (e: MessageEvent) => {
      const to = (e.data as { kompasOpen?: unknown } | null)?.kompasOpen;
      if (typeof to === 'string' && /^\/(?!\/)/.test(to)) router.navigate(to as Href);
    };
    navigator.serviceWorker.addEventListener('message', go);
    return () => navigator.serviceWorker.removeEventListener('message', go);
  }, []);
}
