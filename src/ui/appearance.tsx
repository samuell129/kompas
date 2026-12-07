// Theme mode, wallpaper choice and the owner's own background photos, saved per device in the store's
// meta (never synced), plus the system's accessibility settings. useTheme() gives the resolved tokens.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Appearance, Platform, useColorScheme } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import type { MetaKey, Store } from '../store';
import { removeCustomWall, saveCustomWall } from './customWall';
import {
  buildTheme,
  CUSTOM_WALL,
  DEFAULT_WALL,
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
  /** the owner's own photo per scheme, or null */
  photoLight: string | null;
  photoDark: string | null;
  setMode(m: ThemeMode): void;
  setWall(scheme: Scheme, id: WallId): void;
  /** Opens the photo library; the picked photo becomes that scheme's background. False if cancelled. */
  pickPhoto(scheme: Scheme): Promise<boolean>;
  /** Forgets the photo; the background goes back to the default. */
  removePhoto(scheme: Scheme): void;
}

interface Ctx extends AppearanceState {
  theme: Theme;
}

const AppearanceContext = createContext<Ctx | null>(null);

const KEY = {
  wall: { light: 'wallLight', dark: 'wallDark' },
  photo: { light: 'wallLightPhoto', dark: 'wallDarkPhoto' },
} as const satisfies Record<string, Record<Scheme, MetaKey>>;

type Flag = 'reduceTransparency' | 'highContrast' | 'reduceMotion';
const FLAG: Record<Flag, { query: string; event: 'reduceTransparencyChanged' | 'darkerSystemColorsChanged' | 'reduceMotionChanged'; ios: boolean }> = {
  reduceTransparency: { query: '(prefers-reduced-transparency: reduce)', event: 'reduceTransparencyChanged', ios: true },
  highContrast: { query: '(prefers-contrast: more)', event: 'darkerSystemColorsChanged', ios: true },
  reduceMotion: { query: '(prefers-reduced-motion: reduce)', event: 'reduceMotionChanged', ios: false },
};

/** Live value of a system accessibility switch: iOS via AccessibilityInfo, web via a media query. */
export function useSystemFlag(kind: Flag): boolean {
  const { query, event, ios } = FLAG[kind];
  const [on, setOn] = useState(
    () => Platform.OS === 'web' && typeof matchMedia !== 'undefined' && matchMedia(query).matches,
  );
  useEffect(() => {
    if (Platform.OS === 'web') {
      if (typeof matchMedia === 'undefined') return;
      const mq = matchMedia(query);
      const change = (e: MediaQueryListEvent) => setOn(e.matches);
      mq.addEventListener?.('change', change);
      return () => mq.removeEventListener?.('change', change);
    }
    if (ios && Platform.OS !== 'ios') return;
    const read =
      kind === 'reduceTransparency'
        ? AccessibilityInfo.isReduceTransparencyEnabled
        : kind === 'highContrast'
          ? AccessibilityInfo.isDarkerSystemColorsEnabled
          : AccessibilityInfo.isReduceMotionEnabled;
    read().then(setOn, () => undefined);
    const sub = AccessibilityInfo.addEventListener(event, setOn);
    return () => sub.remove();
  }, [kind, query, event, ios]);
  return on;
}

export const useReducedMotion = () => useSystemFlag('reduceMotion');

interface Choices {
  mode: ThemeMode;
  wallLight: WallId;
  wallDark: WallId;
  photoLight: string | null;
  photoDark: string | null;
}

function useResolved(c: Choices): Theme {
  const system = useColorScheme();
  const reduceTransparency = useSystemFlag('reduceTransparency');
  const highContrast = useSystemFlag('highContrast');
  const scheme = resolveScheme(c.mode, system === 'dark' ? 'dark' : 'light');
  const { wallLight, wallDark, photoLight, photoDark } = c;
  return useMemo(
    () =>
      buildTheme({
        scheme,
        wallLight,
        wallDark,
        customLight: photoLight,
        customDark: photoDark,
        reduceTransparency,
        highContrast,
      }),
    [scheme, wallLight, wallDark, photoLight, photoDark, reduceTransparency, highContrast],
  );
}

const DEFAULT_CHOICES: Choices = {
  mode: 'auto',
  wallLight: DEFAULT_WALL.light,
  wallDark: DEFAULT_WALL.dark,
  photoLight: null,
  photoDark: null,
};

export function AppearanceProvider({ store, children }: { store: Store; children: ReactNode }) {
  const [c, setC] = useState<Choices>(DEFAULT_CHOICES);

  useEffect(() => {
    let cancelled = false;
    const keys: MetaKey[] = ['themeMode', KEY.wall.light, KEY.wall.dark, KEY.photo.light, KEY.photo.dark];
    Promise.all(keys.map((k) => store.getMeta(k)))
      .then(([m, l, d, pl, pd]) => {
        if (cancelled) return;
        setC({
          mode: parseMode(m),
          wallLight: resolveWall(l, 'light', pl).id,
          wallDark: resolveWall(d, 'dark', pd).id,
          photoLight: pl,
          photoDark: pd,
        });
      })
      .catch(() => undefined); // keep the defaults
    return () => {
      cancelled = true;
    };
  }, [store]);

  const save = useCallback(
    (key: MetaKey, value: string | null) => {
      store.setMeta(key, value).catch(() => undefined);
    },
    [store],
  );

  const setMode = useCallback(
    (m: ThemeMode) => {
      setC((p) => ({ ...p, mode: m }));
      save('themeMode', m);
    },
    [save],
  );

  const setWall = useCallback(
    (scheme: Scheme, id: WallId) => {
      setC((p) => {
        const photo = scheme === 'dark' ? p.photoDark : p.photoLight;
        const w = resolveWall(id, scheme, photo).id;
        save(KEY.wall[scheme], w);
        return scheme === 'dark' ? { ...p, wallDark: w } : { ...p, wallLight: w };
      });
    },
    [save],
  );

  const pickPhoto = useCallback(
    async (scheme: Scheme) => {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.85 });
      if (result.canceled || !result.assets?.[0]) return false;
      const previous = scheme === 'dark' ? c.photoDark : c.photoLight;
      const uri = await saveCustomWall(scheme, result.assets[0], previous);
      save(KEY.photo[scheme], uri);
      save(KEY.wall[scheme], CUSTOM_WALL[scheme]);
      setC((p) =>
        scheme === 'dark'
          ? { ...p, photoDark: uri, wallDark: CUSTOM_WALL.dark }
          : { ...p, photoLight: uri, wallLight: CUSTOM_WALL.light },
      );
      return true;
    },
    [c.photoDark, c.photoLight, save],
  );

  const removePhoto = useCallback(
    (scheme: Scheme) => {
      const previous = scheme === 'dark' ? c.photoDark : c.photoLight;
      if (previous) removeCustomWall(previous);
      save(KEY.photo[scheme], null);
      setC((p) => {
        const wasChosen = (scheme === 'dark' ? p.wallDark : p.wallLight) === CUSTOM_WALL[scheme];
        if (wasChosen) save(KEY.wall[scheme], DEFAULT_WALL[scheme]);
        return scheme === 'dark'
          ? { ...p, photoDark: null, wallDark: wasChosen ? DEFAULT_WALL.dark : p.wallDark }
          : { ...p, photoLight: null, wallLight: wasChosen ? DEFAULT_WALL.light : p.wallLight };
      });
    },
    [c.photoDark, c.photoLight, save],
  );

  // iPhone: make native parts (keyboard, alerts, header) follow the chosen mode, not only the system's.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    Appearance.setColorScheme?.(c.mode === 'auto' ? 'unspecified' : c.mode);
  }, [c.mode]);

  const theme = useResolved(c);
  const value = useMemo(
    () => ({ ...c, setMode, setWall, pickPhoto, removePhoto, theme }),
    [c, setMode, setWall, pickPhoto, removePhoto, theme],
  );
  return <AppearanceContext.Provider value={value}>{children}</AppearanceContext.Provider>;
}

const DEFAULTS: AppearanceState = {
  ...DEFAULT_CHOICES,
  setMode: () => undefined,
  setWall: () => undefined,
  pickPhoto: async () => false,
  removePhoto: () => undefined,
};

/** The resolved tokens. Outside an AppearanceProvider (tests, error screens) it uses the defaults. */
export function useTheme(): Theme {
  const ctx = useContext(AppearanceContext);
  const fallback = useResolved(DEFAULT_CHOICES);
  return ctx ? ctx.theme : fallback;
}

export function useAppearance(): AppearanceState {
  return useContext(AppearanceContext) ?? DEFAULTS;
}

export const useReducedTransparency = () => useSystemFlag('reduceTransparency');
