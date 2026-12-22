// How much of the page the phone's keyboard covers. iOS lays the keyboard over the page without resizing it;
// only window.visualViewport tells what is still seen.
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

const SMALLEST_KEYBOARD = 100; // less than this is the browser's own bar

export function keyboardInset(v: { page: number; height: number; offsetTop: number; scale: number }): number {
  if (v.scale > 1.05 || v.page - v.height < SMALLEST_KEYBOARD) return 0;
  return Math.max(0, Math.round(v.page - v.height - v.offsetTop));
}

/** The room to leave at the foot of the page for the keyboard, followed while `on`. */
export function useKeyboardInset(on: boolean): number {
  const [inset, setInset] = useState(0);
  useEffect(() => {
    const vv = Platform.OS === 'web' && typeof window !== 'undefined' ? window.visualViewport : null;
    if (!on || !vv) return;
    const read = () =>
      setInset(keyboardInset({ page: document.documentElement.clientHeight, height: vv.height, offsetTop: vv.offsetTop, scale: vv.scale }));
    read();
    vv.addEventListener('resize', read);
    vv.addEventListener('scroll', read);
    return () => {
      vv.removeEventListener('resize', read);
      vv.removeEventListener('scroll', read);
      setInset(0); // the next keyboard may be another height, or none
    };
  }, [on]);
  return on ? inset : 0;
}

/** Typed on with a finger, or a window as narrow as a phone. */
export function isPhoneLike(width: number): boolean {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
  return width < 600 || window.matchMedia?.('(pointer: coarse)').matches === true;
}
