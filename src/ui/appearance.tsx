// Theme mode and wallpaper choice, saved per device in the store's meta (never synced), plus the
// system's accessibility settings. useTheme() gives the resolved tokens (theme.ts).
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Appearance, Platform, useColorScheme } from 'react-native';
import type { Store } from '../store';
import {
  buildTheme,
  parseMode,
  resolveScheme,
  resolveWall,
  type Scheme,
  type Theme,
  type ThemeMode,
  type WallId,
} from './theme';

export interface AppearanceState {
  mode: ThemeMode;
  wallLight: WallId;
  wallDark: WallId;
  setMode(m: ThemeMode): void;
  setWall(scheme: Scheme, id: WallId): void;
}

interface Ctx extends AppearanceState {
  theme: Theme;
}

const AppearanceContext = createContext<Ctx | null>(null);

/** Live value of a system accessibility switch: iOS via AccessibilityInfo, web via a media query. */
function useSystemFlag(kind: 'reduceTransparency' | 'highContrast'): boolean {
  const query = kind === 'reduceTransparency' ? '(prefers-reduced-transparency: reduce)' : '(prefers-contrast: more)';
  const [on, setOn] = useState(
    () => Platform.OS === 'web' && typeof matchMedia !== 'undefined' && matchMedia(query).matches,
  );
  useEffect(() => {
    if (Platform.OS === 'web') {
      if (typeof matchMedia === 'undefined') return;
      const mq = matchMedia(query);
      const on = (e: MediaQueryListEvent) => setOn(e.matches);
      mq.addEventListener?.('change', on);
      return () => mq.removeEventListener?.('change', on);
    }
    if (Platform.OS !== 'ios') return;
    const read =
      kind === 'reduceTransparency'
        ? AccessibilityInfo.isReduceTransparencyEnabled
        : AccessibilityInfo.isDarkerSystemColorsEnabled;
    read().then(setOn, () => undefined);
    const sub = AccessibilityInfo.addEventListener(
      kind === 'reduceTransparency' ? 'reduceTransparencyChanged' : 'darkerSystemColorsChanged',
      setOn,
    );
    return () => sub.remove();
  }, [kind, query]);
  return on;
}

function useResolved(mode: ThemeMode, wallLight: WallId, wallDark: WallId): Theme {
  const system = useColorScheme();
  const reduceTransparency = useSystemFlag('reduceTransparency');
  const highContrast = useSystemFlag('highContrast');
  const scheme = resolveScheme(mode, system === 'dark' ? 'dark' : 'light');
  return useMemo(
    () => buildTheme({ scheme, wallLight, wallDark, reduceTransparency, highContrast }),
    [scheme, wallLight, wallDark, reduceTransparency, highContrast],
  );
}

export function AppearanceProvider({ store, children }: { store: Store; children: ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>('auto');
  const [wallLight, setWallLight] = useState<WallId>(() => resolveWall(null, 'light').id);
  const [wallDark, setWallDark] = useState<WallId>(() => resolveWall(null, 'dark').id);

  useEffect(() => {
    let cancelled = false;
    Promise.all([store.getMeta('themeMode'), store.getMeta('wallLight'), store.getMeta('wallDark')])
      .then(([m, l, d]) => {
        if (cancelled) return;
        setModeState(parseMode(m));
        setWallLight(resolveWall(l, 'light').id);
        setWallDark(resolveWall(d, 'dark').id);
      })
      .catch(() => undefined); // keep the defaults
    return () => {
      cancelled = true;
    };
  }, [store]);

  const setMode = useCallback(
    (m: ThemeMode) => {
      setModeState(m);
      store.setMeta('themeMode', m).catch(() => undefined);
    },
    [store],
  );
  const setWall = useCallback(
    (scheme: Scheme, id: WallId) => {
      const w = resolveWall(id, scheme).id;
      (scheme === 'dark' ? setWallDark : setWallLight)(w);
      store.setMeta(scheme === 'dark' ? 'wallDark' : 'wallLight', w).catch(() => undefined);
    },
    [store],
  );

  // iPhone: make native parts (keyboard, alerts, header) follow the chosen mode, not only the system's.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    Appearance.setColorScheme?.(mode === 'auto' ? 'unspecified' : mode);
  }, [mode]);

  const theme = useResolved(mode, wallLight, wallDark);
  const value = useMemo(
    () => ({ mode, wallLight, wallDark, setMode, setWall, theme }),
    [mode, wallLight, wallDark, setMode, setWall, theme],
  );
  return <AppearanceContext.Provider value={value}>{children}</AppearanceContext.Provider>;
}

const DEFAULTS: AppearanceState = {
  mode: 'auto',
  wallLight: resolveWall(null, 'light').id,
  wallDark: resolveWall(null, 'dark').id,
  setMode: () => undefined,
  setWall: () => undefined,
};

/** The resolved tokens. Outside an AppearanceProvider (tests, error screens) it uses the defaults. */
export function useTheme(): Theme {
  const ctx = useContext(AppearanceContext);
  const fallback = useResolved(DEFAULTS.mode, DEFAULTS.wallLight, DEFAULTS.wallDark);
  return ctx ? ctx.theme : fallback;
}

export function useAppearance(): AppearanceState {
  return useContext(AppearanceContext) ?? DEFAULTS;
}
