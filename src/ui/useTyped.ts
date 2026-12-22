// A box you type in, over a value that is also saved elsewhere (another device, another window). It shows
// the saved value, and follows it, as long as nothing typed here is waiting. What is typed stays in the
// box until it is left; `base`, the text the typing started from, goes with the save, which then sees
// whether the file changed meanwhile (model/typedSave.ts).
import { useState } from 'react';
import { sameTyped } from '../model/typedSave';

type Same<T> = (a: T, b: T) => boolean;

export interface Typing<T> {
  shown: T;
  base: T;
  /** The latest things typed here, to know this box's own saves when they come back. */
  mine: T[];
}
const REMEMBER = 40;

export const typeIn = <T>(s: Typing<T>, value: T): Typing<T> => ({
  ...s,
  shown: value,
  mine: [...s.mine.slice(1 - REMEMBER), value],
});

/** The box after the saved value may have changed; the same object when there is nothing to do. */
export function follow<T>(s: Typing<T>, stored: T, focused: boolean, same: Same<T> = sameTyped): Typing<T> {
  if (same(stored, s.base)) return s;
  if (same(stored, s.shown)) return { ...s, base: stored };
  if (s.mine.some((v) => same(v, stored))) return { ...s, base: stored }; // an earlier save of this box, typed on since
  if (focused && !same(s.shown, s.base)) return s; // typing goes on; saving it makes a conflict copy
  return { shown: stored, base: stored, mine: [] };
}

export interface Guard {
  onFocus: () => void;
  onBlur: () => void;
}

/** [shown, set, guard, base]. Pass `guard` to the box and `base` to the save. */
export function useTyped<T = string>(stored: T): [T, (v: T) => void, Guard, T] {
  const [state, setState] = useState<Typing<T>>({ shown: stored, base: stored, mine: [] });
  const [focused, setFocused] = useState(false);
  const next = follow(state, stored, focused);
  if (next !== state) setState(next);
  return [
    next.shown,
    (v) => setState((s) => typeIn(s, v)),
    { onFocus: () => setFocused(true), onBlur: () => setFocused(false) },
    next.base,
  ];
}

/** The same for a page's many boxes, by key; a box nobody typed in simply shows what is stored. */
export function useTypedFields(stored: (key: string) => string) {
  const [boxes, setBoxes] = useState<Record<string, Typing<string>>>({});
  const [focused, setFocused] = useState<string | null>(null);
  let next = boxes;
  for (const k of Object.keys(boxes)) {
    const s = follow(boxes[k], stored(k), focused === k);
    if (s !== boxes[k]) next = { ...next, [k]: s };
  }
  if (next !== boxes) setBoxes(next);
  const base = (key: string) => next[key]?.base ?? stored(key);
  return {
    shown: (key: string) => next[key]?.shown ?? stored(key),
    base,
    type: (key: string, v: string) => setBoxes((b) => ({ ...b, [key]: typeIn(b[key] ?? { shown: v, base: base(key), mine: [] }, v) })),
    guard: (key: string): Guard => ({
      onFocus: () => setFocused(key),
      onBlur: () => setFocused((f) => (f === key ? null : f)),
    }),
  };
}
