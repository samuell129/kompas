// Theme mode and wallpaper choice, saved per device in the store's meta (never synced), the owner's
// own background photos (a gallery shared by every device through OneDrive: wallGallery.ts), plus the
// system's accessibility settings. useTheme() gives the resolved tokens.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Appearance, Platform, useColorScheme } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import type { MetaKey, Store } from '../store';
import { pictureToDataUri, removeOldFile } from './customWall';
import { usePrinting } from './paper';
import { addWall, listWalls, removeWall, type WallPhoto } from './wallGallery';
import {
  buildTheme,
  CUSTOM_WALL,
  DEFAULT_WALL,
  parseMode,
  resolveScheme,
  resolveWall,
  sheetTheme,
  type Scheme,
  type Theme,
  type ThemeMode,
  type WallId,
} from './theme';

export interface AppearanceState {
  mode: ThemeMode;
  wallLight: WallId;
  wallDark: WallId;
  /** the shared gallery of the owner's photos, oldest first */
  photos: WallPhoto[];
  /** the gallery photo this device uses per scheme (its id), or null */
  photoLight: string | null;
  photoDark: string | null;
  setMode(m: ThemeMode): void;
  setWall(scheme: Scheme, id: WallId): void;
  /** Opens the photo library; the picked photo joins the gallery and becomes that scheme's background. False if cancelled. */
  addPhoto(scheme: Scheme): Promise<boolean>;
  /** Uses a gallery photo as that scheme's background on this device. */
  choosePhoto(scheme: Scheme, id: string): void;
  /** Removes the photo from the gallery on every device; a background using it goes back to the default. */
  removePhoto(id: string): void;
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
const FLAG: Record<
  Flag,
  { query: string; event: 'reduceTransparencyChanged' | 'darkerSystemColorsChanged' | 'reduceMotionChanged'; ios: boolean }
> = {
  reduceTransparency: { query: '(prefers-reduced-transparency: reduce)', event: 'reduceTransparencyChanged', ios: true },
  highContrast: { query: '(prefers-contrast: more)', event: 'darkerSystemColorsChanged', ios: true },
  reduceMotion: { query: '(prefers-reduced-motion: reduce)', event: 'reduceMotionChanged', ios: false },
};

/** Live value of a system accessibility switch: iOS via AccessibilityInfo, web via a media query. */
export function useSystemFlag(kind: Flag): boolean {
  const { query, event, ios } = FLAG[kind];
  const [on, setOn] = useState(() => Platform.OS === 'web' && typeof matchMedia !== 'undefined' && matchMedia(query).matches);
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
  // On paper: dark words on white, nothing see-through.
  const printing = usePrinting();
  const scheme = printing ? 'light' : resolveScheme(c.mode, system === 'dark' ? 'dark' : 'light');
  const { wallLight, wallDark, photoLight, photoDark } = c;
  return useMemo(
    () =>
      buildTheme({
        scheme,
        wallLight,
        wallDark,
        customLight: photoLight,
        customDark: photoDark,
        reduceTransparency: reduceTransparency || printing,
        highContrast,
      }),
    [scheme, wallLight, wallDark, photoLight, photoDark, reduceTransparency, highContrast, printing],
  );
}

/** Saved before photos synced: the picture itself (web) or a file (iPhone), not a gallery id. */
const isOldPhoto = (v: string | null): v is string => !!v && (v.startsWith('data:') || v.includes('://'));

// One migration per store, even if the provider mounts twice (React strict mode).
const migrations = new WeakMap<Store, Promise<void>>();

/** Moves a photo kept on this device by an older Kompas into the shared gallery. */
function migrateOldPhotos(store: Store): Promise<void> {
  let p = migrations.get(store);
  if (!p) {
    p = (async () => {
      for (const key of [KEY.photo.light, KEY.photo.dark]) {
        const old = await store.getMeta(key);
        if (!isOldPhoto(old)) continue;
        try {
          const uri = old.startsWith('data:') ? old : await pictureToDataUri({ uri: old });
          await store.setMeta(key, await addWall(store, uri));
          if (!old.startsWith('data:')) removeOldFile(old);
        } catch (e) {
          console.warn('Appearance: could not move your photo into the shared gallery, will retry', e);
        }
      }
    })();
    migrations.set(store, p);
  }
  return p;
}

const samePhotos = (a: WallPhoto[], b: WallPhoto[]) =>
  a.length === b.length && a.every((x, i) => x.id === b[i].id && x.localId === b[i].localId);

/** The shared gallery, kept up to date as sync brings photos in or takes them away. */
function usePhotos(store: Store): WallPhoto[] {
  const [photos, setPhotos] = useState<WallPhoto[]>([]);
  useEffect(() => {
    let cancelled = false;
    const load = () =>
      store
        .getAll()
        .then((all) => {
          if (cancelled) return;
          const next = listWalls(all);
          setPhotos((prev) => (samePhotos(prev, next) ? prev : next));
        })
        .catch(() => undefined);
    load();
    const unsubscribe = store.subscribe(load);
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [store]);
  return photos;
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
  const photos = usePhotos(store);

  useEffect(() => {
    let cancelled = false;
    const keys: MetaKey[] = ['themeMode', KEY.wall.light, KEY.wall.dark, KEY.photo.light, KEY.photo.dark];
    migrateOldPhotos(store)
      .then(() => Promise.all(keys.map((k) => store.getMeta(k))))
      .then(([m, l, d, pl, pd]) => {
        if (cancelled) return;
        // A chosen photo may not have synced in yet: keep the choice, the theme falls back meanwhile.
        setC({
          mode: parseMode(m),
          wallLight: l === CUSTOM_WALL.light ? l : resolveWall(l, 'light').id,
          wallDark: d === CUSTOM_WALL.dark ? d : resolveWall(d, 'dark').id,
          photoLight: isOldPhoto(pl) ? null : pl,
          photoDark: isOldPhoto(pd) ? null : pd,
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
        const w = id === CUSTOM_WALL[scheme] && photo ? id : resolveWall(id, scheme).id;
        save(KEY.wall[scheme], w);
        return scheme === 'dark' ? { ...p, wallDark: w } : { ...p, wallLight: w };
      });
    },
    [save],
  );

  const choosePhoto = useCallback(
    (scheme: Scheme, id: string) => {
      save(KEY.photo[scheme], id);
      save(KEY.wall[scheme], CUSTOM_WALL[scheme]);
      setC((p) =>
        scheme === 'dark' ? { ...p, photoDark: id, wallDark: CUSTOM_WALL.dark } : { ...p, photoLight: id, wallLight: CUSTOM_WALL.light },
      );
    },
    [save],
  );

  const addPhoto = useCallback(
    async (scheme: Scheme) => {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.85 });
      if (result.canceled || !result.assets?.[0]) return false;
      const asset = result.assets[0];
      const id = await addWall(store, await pictureToDataUri({ uri: asset.uri, file: asset.file }));
      choosePhoto(scheme, id);
      return true;
    },
    [store, choosePhoto],
  );

  const removePhoto = useCallback(
    (id: string) => {
      removeWall(store, id).catch(() => undefined);
      setC((p) => {
        const next = { ...p };
        for (const scheme of ['light', 'dark'] as const) {
          const photoKey = scheme === 'dark' ? 'photoDark' : 'photoLight';
          const wallKey = scheme === 'dark' ? 'wallDark' : 'wallLight';
          if (p[photoKey] !== id) continue;
          next[photoKey] = null;
          save(KEY.photo[scheme], null);
          if (p[wallKey] === CUSTOM_WALL[scheme]) {
            next[wallKey] = DEFAULT_WALL[scheme];
            save(KEY.wall[scheme], DEFAULT_WALL[scheme]);
          }
        }
        return next;
      });
    },
    [store, save],
  );

  // iPhone: make native parts (keyboard, alerts, header) follow the chosen mode, not only the system's.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    Appearance.setColorScheme?.(c.mode === 'auto' ? 'unspecified' : c.mode);
  }, [c.mode]);

  // The theme needs the chosen photos' pictures; a photo removed elsewhere falls back to the default.
  const uriOf = (id: string | null) => (id ? (photos.find((p) => p.id === id)?.uri ?? null) : null);
  const uriLight = uriOf(c.photoLight);
  const uriDark = uriOf(c.photoDark);
  const theme = useResolved({ ...c, photoLight: uriLight, photoDark: uriDark });
  const value = useMemo(
    () => ({
      ...c,
      wallLight: resolveWall(c.wallLight, 'light', uriLight).id,
      wallDark: resolveWall(c.wallDark, 'dark', uriDark).id,
      photos,
      setMode,
      setWall,
      addPhoto,
      choosePhoto,
      removePhoto,
      theme,
    }),
    [c, uriLight, uriDark, photos, setMode, setWall, addPhoto, choosePhoto, removePhoto, theme],
  );
  return <AppearanceContext.Provider value={value}>{children}</AppearanceContext.Provider>;
}

const DEFAULTS: AppearanceState = {
  ...DEFAULT_CHOICES,
  setMode: () => undefined,
  setWall: () => undefined,
  photos: [],
  addPhoto: async () => false,
  choosePhoto: () => undefined,
  removePhoto: () => undefined,
};

/** Inside the PC's white sheet (src/ui/Sheet.tsx). */
export const OnSheetContext = createContext(false);

/** The resolved tokens. Outside an AppearanceProvider (tests, error screens) it uses the defaults. */
export function useTheme(): Theme {
  const ctx = useContext(AppearanceContext);
  const fallback = useResolved(DEFAULT_CHOICES);
  const onSheet = useContext(OnSheetContext);
  const theme = ctx ? ctx.theme : fallback;
  return useMemo(() => (onSheet ? sheetTheme(theme) : theme), [onSheet, theme]);
}

export function useAppearance(): AppearanceState {
  return useContext(AppearanceContext) ?? DEFAULTS;
}
