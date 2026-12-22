// A many-line field as tall as its text (a long title is readable whole; a short one stays one line).
// The phone app's fields do this themselves; a web textarea has to be told.
import { useCallback, useLayoutEffect, useRef, type ComponentRef } from 'react';
import { Platform, type TextInput } from 'react-native';

export function useGrowingField(text: string) {
  const ref = useRef<ComponentRef<typeof TextInput>>(null);
  const fit = useCallback(() => {
    const el = Platform.OS === 'web' ? (ref.current as unknown as HTMLTextAreaElement | null) : null;
    if (!el?.style) return;
    el.style.minHeight = '0';
    el.style.height = '0';
    const borders = el.offsetHeight - el.clientHeight;
    const need = el.scrollHeight + borders;
    el.style.minHeight = '';
    el.style.height = `${need}px`;
    el.style.overflow = 'hidden';
  }, []);
  useLayoutEffect(fit, [fit, text]);
  return { ref, onLayout: fit }; // onLayout: the width changed (the phone turned, a window resized)
}
