// The PC app's top bar exists only on the web build (DesktopBar.web.tsx); the phone app has none.
import type { ReactNode } from 'react';

export const DESKTOP_BAR_HEIGHT = 0;
export function DesktopBar(_: { ink: string; children?: ReactNode }) {
  return null;
}
export function DesktopBarTools() {
  return null;
}
export function hasDesktopBar(): boolean {
  return false;
}
export function useFocusPillOpen(): boolean {
  return false;
}
