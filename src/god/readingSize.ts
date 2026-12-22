// The text size a reflection is read in, remembered on this device (the page menu's Text size scales
// the whole app instead).
import { useSyncExternalStore } from 'react';
import { deviceStorage } from '../ui/deviceStorage';

const KEY = 'kompas.readingSize';
export const READING_SIZES = [17, 19, 21, 24, 28] as const;
export type ReadingSize = (typeof READING_SIZES)[number];
const DEFAULT: ReadingSize = 19;

let size: ReadingSize = READING_SIZES.find((n) => String(n) === deviceStorage.get(KEY)) ?? DEFAULT;
const listeners = new Set<() => void>();
const read = () => size;

export function setReadingSize(next: ReadingSize) {
  size = next;
  deviceStorage.set(KEY, next === DEFAULT ? null : String(next));
  listeners.forEach((l) => l());
}

export const stepReadingSize = (dir: 1 | -1) => setReadingSize(READING_SIZES[READING_SIZES.indexOf(size) + dir] ?? size);

export function useReadingSize(): ReadingSize {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    read,
    read,
  );
}
