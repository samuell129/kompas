// The PC app's top bar exists only on the web build (DesktopBar.web.tsx); the phone app has none.
export const DESKTOP_BAR_HEIGHT = 0;
export function DesktopBar(_: { ink: string }) {
  return null;
}
export function hasDesktopBar(): boolean {
  return false;
}
