import { useEffect, useRef, type RefObject } from 'react';
import { Platform } from 'react-native';

/** Web: Escape or a press outside `box` closes the list in it. Escape goes no further: a dialog behind stays open. */
export function useCloseOnLeave(open: boolean, box: RefObject<unknown>, close: (byKey: boolean) => void) {
  const latest = useRef(close);
  useEffect(() => {
    latest.current = close;
  });
  useEffect(() => {
    if (!open || Platform.OS !== 'web' || typeof document === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      // react-native-web's Modal closes on the key's release, so that one stops here too.
      document.addEventListener('keyup', (up) => up.key === 'Escape' && up.stopPropagation(), { capture: true, once: true });
      latest.current(true);
    };
    const onPress = (e: Event) => {
      const el = box.current as HTMLElement | null;
      if (el && !el.contains(e.target as Node)) latest.current(false);
    };
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('pointerdown', onPress, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('pointerdown', onPress, true);
    };
  }, [open, box]);
}
