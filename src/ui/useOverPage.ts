// A small list drawn over the whole page (BodyPortal) beside its button or field: a card or a dialog it stands in would
// cut it off, and the next line would lie over it. It goes away with Escape, a press elsewhere, or when the page moves.
import { useEffect, useRef, useState, type RefObject } from 'react';
import { Platform, type ViewStyle } from 'react-native';
import { useCloseOnLeave } from './useCloseOnLeave';
import { pageZoom } from './useWindowSize';

const EDGE = 8;

export function useOverPage(
  box: RefObject<unknown>,
  list: RefObject<unknown>,
  size: { width: number; height: number; align: 'left' | 'right' },
  onClose?: (byKey: boolean) => void,
) {
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null);
  const open = place !== null;
  const show = () => {
    const el = box.current as Partial<HTMLElement> | null;
    const r = el?.getBoundingClientRect?.();
    if (!r) return setPlace({ left: 0, top: 0 }); // the phone app: it stands beside its button
    const zoom = pageZoom();
    const [w, h] = [window.innerWidth / zoom, window.innerHeight / zoom];
    const left = size.align === 'left' ? r.left / zoom : r.right / zoom - size.width;
    const under = r.bottom / zoom + 4;
    setPlace({
      left: Math.max(EDGE, Math.min(left, w - size.width - EDGE)),
      top: under + size.height + EDGE <= h ? under : Math.max(EDGE, r.top / zoom - size.height - 4),
    });
  };
  const close = (byKey = false) => {
    setPlace(null);
    onClose?.(byKey);
  };
  const inside = useRef({
    contains: (n: Node) => [box, list].some((x) => !!(x.current as HTMLElement | null)?.contains?.(n)),
  });
  useCloseOnLeave(open, inside as RefObject<unknown>, close);
  useEffect(() => {
    if (!open || Platform.OS !== 'web') return;
    const moved = (e: Event) => e.target !== list.current && setPlace(null);
    window.addEventListener('scroll', moved, true);
    window.addEventListener('resize', moved);
    return () => {
      window.removeEventListener('scroll', moved, true);
      window.removeEventListener('resize', moved);
    };
  }, [open, list]);
  const style = (place &&
    (Platform.OS === 'web'
      ? { position: 'fixed', ...place, zIndex: 10000 }
      : { position: 'absolute', top: 46, right: 0 })) as ViewStyle | null;
  return { open, show, close, style };
}
