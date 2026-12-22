// The highlight of a switch or of the phone bar travels to the option that was tapped (22 Dec 2026) instead of
// jumping. Web only, plain CSS. The place is kept in per cent of the row, so page zoom (Text size) and a
// sheet that is still growing do not matter. Until it is measured the option draws its own background.
import { useLayoutEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Platform, StyleSheet, View, type ViewStyle } from 'react-native';
import { useReducedMotion } from './appearance';
import { OUT } from './motion';

const web = Platform.OS === 'web';
export const GLIDE_MS = 280;

interface Box {
  index: number;
  left: number;
  top: number;
  width: number;
  height: number;
}
/** The last place lit, by name: for bars that take each other's place (the phone bar of a tab and of Personal). */
const lit = new Map<string, Box>();

const near = (a: number, b: number) => Math.abs(a - b) < 0.05;
const same = (a: Box, b: Box) =>
  a.index === b.index && near(a.left, b.left) && near(a.top, b.top) && near(a.width, b.width) && near(a.height, b.height);

/** Where `item` is inside `row`, in per cent of the room within the row's border; null while the row is hidden. */
function boxIn(row: HTMLElement, item: Element, index: number): Box | null {
  const r = row.getBoundingClientRect();
  if (!r.width || !r.height) return null;
  const i = item.getBoundingClientRect();
  const border = (r.width * row.clientLeft) / (row.offsetWidth || r.width);
  const w = r.width - 2 * border;
  const h = r.height - 2 * border;
  return {
    index,
    left: ((i.left - r.left - border) / w) * 100,
    top: ((i.top - r.top - border) / h) * 100,
    width: (i.width / w) * 100,
    height: (i.height / h) * 100,
  };
}

/**
 * `glide` goes into the row right before its options; `gliding`: it is drawn, so the chosen option needs no
 * background of its own. `index`: the chosen option, −1 for none. `memory`: go on from where the last row of
 * this name was lit.
 */
export function useGlide(index: number, look: ViewStyle, memory?: string): { glide: ReactNode; gliding: boolean } {
  const still = useReducedMotion();
  const mark = useRef<ComponentRef<typeof View>>(null);
  const [box, setBox] = useState<(Box & { moves: boolean }) | null>(null);

  useLayoutEffect(() => {
    const el = web ? (mark.current as unknown as HTMLElement | null) : null;
    const row = el?.parentElement;
    if (!el || !row) return;
    let frame = 0;
    const options: Element[] = [];
    for (let x = el.nextElementSibling; x; x = x.nextElementSibling) options.push(x);

    const measure = () => {
      if (!options[index]) return setBox(null);
      const now = boxIn(row, options[index], index);
      if (!now) return; // hidden behind another page: measured again when it shows
      const from = memory && lit.get(memory);
      if (memory) lit.set(memory, now);
      if (from && from.index !== index && !still) {
        // Another bar was lit last: start where it was.
        setBox({ ...from, moves: false });
        frame = requestAnimationFrame(() => {
          frame = requestAnimationFrame(() => setBox({ ...now, moves: true }));
        });
        return;
      }
      setBox((old) => (old && same(old, now) ? old : { ...now, moves: !still && !!old && old.index !== index }));
    };
    measure();
    const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    [row, ...options].forEach((x) => watch?.observe(x));
    return () => {
      cancelAnimationFrame(frame);
      watch?.disconnect();
    };
  }, [index, still, memory]);

  if (!web) return { glide: null, gliding: false };
  return {
    gliding: box !== null,
    glide: (
      <View
        ref={mark}
        testID="glide"
        pointerEvents="none"
        style={[
          styles.glide,
          look,
          box
            ? { left: `${box.left}%`, top: `${box.top}%`, width: `${box.width}%`, height: `${box.height}%` }
            : { display: 'none' },
          box?.moves && styles.moves,
        ]}
      />
    ),
  };
}

const styles = StyleSheet.create({
  glide: { position: 'absolute' },
  moves: {
    transitionProperty: 'left, top, width, height',
    transitionDuration: `${GLIDE_MS}ms`,
    transitionTimingFunction: OUT,
  } as object,
});
