import { useCallback, useLayoutEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from 'expo-router';

/**
 * While this screen is the focused one, calls `focus` each time the app comes back to the
 * foreground (AppState 'active'), so the capture box is ready to type into again.
 */
export function useFocusOnActive(focus: () => void): void {
  const focusRef = useRef(focus);
  useLayoutEffect(() => {
    focusRef.current = focus;
  });
  useFocusEffect(
    useCallback(() => {
      let timer: ReturnType<typeof setTimeout> | null = null;
      const sub = AppState.addEventListener('change', (state) => {
        if (state !== 'active') return;
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => focusRef.current(), 0); // after the window is interactive again
      });
      return () => {
        if (timer) clearTimeout(timer);
        sub.remove();
      };
    }, []),
  );
}
