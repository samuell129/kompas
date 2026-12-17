// Text size (the page menu): 80–150 % for all of Kompas on this device, in steps of 10, remembered
// like Stretch. On the web it is CSS zoom on the page, so everything grows together; the phone
// follows the system text size instead.
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import { deviceStorage } from './deviceStorage';

const KEY = 'kompas.textSize';
export const TEXT_MIN = 80;
export const TEXT_MAX = 150;
const clamp = (n: number) => Math.min(TEXT_MAX, Math.max(TEXT_MIN, Math.round(n / 10) * 10));

const saved = Number(deviceStorage.get(KEY));
let size = saved ? clamp(saved) : 100;
const listeners = new Set<() => void>();

function apply() {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  if (!document.getElementById('kompas-text-size')) {
    const style = document.createElement('style');
    style.id = 'kompas-text-size';
    style.textContent = 'html { zoom: var(--kompas-zoom, 1); }';
    document.head.appendChild(style);
  }
  const s = document.documentElement.style;
  if (size === 100) s.removeProperty('--kompas-zoom');
  else s.setProperty('--kompas-zoom', String(size / 100));
}
apply();

export const textSize = () => size;

export function setTextSize(next: number) {
  size = clamp(next);
  deviceStorage.set(KEY, size === 100 ? null : String(size));
  apply();
  listeners.forEach((l) => l());
}

export const stepTextSize = (dir: 1 | -1) => setTextSize(size + dir * 10);

export function useTextSize(): number {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    textSize,
    textSize,
  );
}
