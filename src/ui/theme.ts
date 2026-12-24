// Kompas glass UI tokens (docs/superpowers/plans/2026-12-07-kompas-glass-ui.md, section 3).
// Pure functions only: the hook and the saved choices live in appearance.tsx.

export type Scheme = 'light' | 'dark';
export type ThemeMode = 'auto' | Scheme;
export const THEME_MODES: readonly ThemeMode[] = ['auto', 'light', 'dark'];

export type BuiltInWallId = 'dawn' | 'studio' | 'plain-light' | 'night' | 'graphite' | 'plain-dark';
/** The owner's own photo, one per scheme, saved on this device only. */
export type CustomWallId = 'custom-light' | 'custom-dark';
export type WallId = BuiltInWallId | CustomWallId;

export const CUSTOM_WALL: Record<Scheme, CustomWallId> = { light: 'custom-light', dark: 'custom-dark' };

export interface Wallpaper {
  id: WallId;
  label: string;
  scheme: Scheme;
  /** false for the plain choices: no image, only `color`. */
  image: boolean;
  /** solid colour behind (or instead of) the image. */
  color: string;
  /** title colours on this wallpaper */
  onWall: string;
  onWall2: string;
  /** custom photos only: where the image is (file or data URI) */
  uri?: string;
  /** custom photos only: a wash over the photo so titles stay readable on any picture (contrast.test.ts) */
  scrim?: string;
}

export const WALLPAPERS: readonly (Wallpaper & { id: BuiltInWallId })[] = [
  {
    id: 'dawn',
    label: 'Dawn',
    scheme: 'light',
    image: true,
    color: '#f0eeea',
    onWall: '#10223d',
    onWall2: '#2c4563',
  },
  {
    id: 'studio',
    label: 'Studio',
    scheme: 'light',
    image: true,
    color: '#f0eeea',
    onWall: '#1d1d1f',
    onWall2: '#4a4a4f',
  },
  {
    id: 'plain-light',
    label: 'Plain',
    scheme: 'light',
    image: false,
    color: '#f0eeea',
    onWall: '#1d1d1f',
    onWall2: '#5e5e63', // 5.6:1 on the plain wall (Phase 6; #6e6e73 was 4.4)
  },
  {
    id: 'night',
    label: 'Night',
    scheme: 'dark',
    image: true,
    color: '#18191b',
    onWall: '#ffffff',
    onWall2: '#d5deec',
  },
  {
    id: 'graphite',
    label: 'Graphite',
    scheme: 'dark',
    image: true,
    color: '#18191b',
    onWall: '#ffffff',
    onWall2: '#c9ced8',
  },
  {
    id: 'plain-dark',
    label: 'Plain',
    scheme: 'dark',
    image: false,
    color: '#18191b',
    onWall: '#f5f5f7',
    onWall2: '#a9afbb',
  },
];

export const DEFAULT_WALL: Record<Scheme, WallId> = { light: 'studio', dark: 'graphite' };

export function wallpapersFor(scheme: Scheme): Wallpaper[] {
  return WALLPAPERS.filter((w) => w.scheme === scheme);
}

function customWall(scheme: Scheme, uri: string): Wallpaper {
  const dark = scheme === 'dark';
  return {
    id: CUSTOM_WALL[scheme],
    label: 'Your photo',
    scheme,
    image: true,
    uri,
    color: dark ? '#18191b' : '#f0eeea',
    onWall: dark ? '#ffffff' : '#1d1d1f',
    onWall2: dark ? '#e3e7ee' : '#3a3a3e',
    scrim: dark ? 'rgba(0,0,0,0.7)' : 'rgba(240,238,234,0.8)',
  };
}

/**
 * A saved id that is unknown, missing or of the other scheme falls back to that scheme's default.
 * The custom choice needs its photo: without one it also falls back.
 */
export function resolveWall(id: string | null | undefined, scheme: Scheme, customUri?: string | null): Wallpaper {
  if (id === CUSTOM_WALL[scheme] && customUri) return customWall(scheme, customUri);
  const w = WALLPAPERS.find((x) => x.id === id && x.scheme === scheme);
  return w ?? WALLPAPERS.find((x) => x.id === DEFAULT_WALL[scheme])!;
}

export function parseMode(v: string | null | undefined): ThemeMode {
  return v === 'light' || v === 'dark' ? v : 'auto';
}

export function resolveScheme(mode: ThemeMode, system: Scheme | null | undefined): Scheme {
  if (mode !== 'auto') return mode;
  return system === 'dark' ? 'dark' : 'light';
}

const COLORS = {
  light: {
    wallColor: '#f0eeea',
    // A3 Gallery (22 Dec): cards are solid (solidCard); only the floating bars are glass.
    glass: 'rgba(255,255,255,0.8)',
    glass2: 'rgba(60,60,67,0.1)', // a control, tile or hovered row on a card, a menu or a bar
    control: '#ffffff', // a control straight on the wallpaper
    field: '#f7f7f9', // a text field, on a card or on the wallpaper, and its border
    fieldLine: '#c4c4ca',
    edge: 'rgba(255,255,255,0.7)',
    paper: '#ffffff',
    solidCard: '#ffffff',
    ink: '#1d1d1f',
    mute: '#5f6066',
    fill: '#0066cc',
    link: '#0060c0',
    danger: '#c80014',
    onWallLink: '#004a99', // a link and a warning straight on the wallpaper
    onWallDanger: '#980010',
    line: 'rgba(0,0,0,0.12)',
    // Roles that had colour literals in screens (Hallmark polish, 18 Dec).
    onFill: '#ffffff', // text and icons on the blue fill or a selected chip
    onInk: '#ffffff', // text on a circle filled with ink (today in a month grid)
    onLight: '#1d1d1f', // text on a pill that stays white in both schemes
    tile: '#ffffff', // a tile inside a glass card
    plate: '#ffffff', // the chosen option of a switch
    menu: '#ffffff', // dropdowns, pickers, menus
    bar: '#f2f2f7', // the phone's format row
    shadow: '#000000',
    success: '#34c759',
    warning: '#ff9500',
    today: '#0066cc', // under white: today's number (red is only for overdue and delete, 24 Dec)
    // Phase 6: text on cards meets 4.5:1 on the worst wallpaper (tests/ui/contrast.test.ts); icons 3:1.
    gain: '#13773a', // money up, "Left", income amounts
    loss: '#c00012', // money down, "Over", overdue
    rating: '#b86e00', // rating stars
    toast: '#1d1d1f',
    onToast: '#f5f5f7',
    toastLink: '#2997ff',
    stageLabel: '#ffb400', // worship lyrics on the big screen (always dark)
    stageChord: '#7fb2ff',
    docPaper: '#ffffff', // a document or sheet shown as printed
    videoBack: '#000000',
  },
  dark: {
    wallColor: '#18191b',
    glass: 'rgba(28,31,38,0.8)',
    glass2: 'rgba(255,255,255,0.08)',
    control: '#2b2e36',
    field: '#24262c',
    fieldLine: '#50545e',
    edge: 'rgba(255,255,255,0.14)',
    paper: '#1b1d22',
    solidCard: '#1b1d22',
    ink: '#f5f5f7',
    mute: '#a9afbb',
    fill: '#0071e3',
    link: '#55adff',
    danger: '#ff857e',
    onWallLink: '#8cc8ff',
    onWallDanger: '#ffaea8',
    line: 'rgba(255,255,255,0.12)',
    onFill: '#ffffff',
    onInk: '#000000',
    onLight: '#1d1d1f',
    tile: 'rgba(255,255,255,0.08)',
    plate: '#4a4e58',
    menu: '#2c2c2e',
    bar: '#1c1c1e',
    shadow: '#000000',
    success: '#30d158',
    warning: '#ff9f0a',
    today: '#0071e3',
    gain: '#30d158',
    loss: '#ff857e',
    rating: '#ff9f0a',
    toast: '#f5f5f7',
    onToast: '#1d1d1f',
    toastLink: '#0066cc',
    stageLabel: '#ffb400',
    stageChord: '#7fb2ff',
    docPaper: '#ffffff',
    videoBack: '#000000',
  },
} as const;

// Increase Contrast (obsidian_glass app.css, prefers-contrast: more): stronger secondary text and separators.
const CONTRAST = {
  light: { mute: '#48484a', line: '#aeaeb2', fieldLine: '#7c7c80' },
  dark: { mute: '#d1d1d6', line: '#636366', fieldLine: '#98989d' },
} as const;

export const radii = { card: 22, inner: 14, field: 11, pill: 999 } as const;
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 22 } as const;
export const type = {
  largeTitle: { fontSize: 34, fontWeight: '700', letterSpacing: -1.02 },
  section: { fontSize: 20, fontWeight: '700', letterSpacing: -0.4 },
  body: { fontSize: 16, lineHeight: 23 },
  small: { fontSize: 13 },
} as const;
export const motion = { press: 120, sheet: 240, pressScale: 0.97, wallFade: 200 } as const;

export interface ThemeInput {
  scheme: Scheme;
  wallLight?: string | null;
  wallDark?: string | null;
  customLight?: string | null;
  customDark?: string | null;
  reduceTransparency?: boolean;
  highContrast?: boolean;
}

export type Theme = ReturnType<typeof buildTheme>;

export function buildTheme({
  scheme,
  wallLight,
  wallDark,
  customLight,
  customDark,
  reduceTransparency = false,
  highContrast = false,
}: ThemeInput) {
  const dark = scheme === 'dark';
  const base = COLORS[scheme];
  const c = highContrast ? { ...base, ...CONTRAST[scheme] } : { ...base };
  const chosen = dark ? resolveWall(wallDark, scheme, customDark) : resolveWall(wallLight, scheme, customLight);
  // Reduce Transparency or Increase Contrast: no image behind, solid cards.
  const solid = reduceTransparency || highContrast;
  const plain = WALLPAPERS.find((w) => w.scheme === scheme && !w.image)!;
  const wall: Wallpaper =
    solid && chosen.image ? { ...chosen, image: false, color: plain.color, uri: undefined, scrim: undefined } : chosen;
  const titles = solid ? { onWall: plain.onWall, onWall2: plain.onWall2 } : { onWall: wall.onWall, onWall2: wall.onWall2 };
  const glass = solid ? c.solidCard : c.glass;

  return {
    dark,
    scheme,
    solid,
    wall,
    ...c,
    glass,
    ...titles,
    radii,
    space,
    type,
    motion,
    // The wallpaper is drawn once behind the navigator, so screens themselves are see-through.
    // Names the screens used before the glass redesign; they map onto the new tokens until Task 4 restyles them.
    bg: 'transparent',
    text: c.ink,
    muted: c.mute,
    border: c.line,
    card: c.solidCard,
    tint: c.link,
  };
}

/** The same theme on the PC's white sheet: what stood on the wallpaper now stands on the card colour, and titles are smaller. */
export function sheetTheme(t: Theme): Theme {
  return {
    ...t,
    onWall: t.ink,
    onWall2: t.mute,
    onWallLink: t.link,
    onWallDanger: t.danger,
    control: t.dark ? '#2b2e36' : '#ebebec', // glass2 on the sheet, as one solid colour
    type: { ...t.type, largeTitle: { fontSize: 28, fontWeight: '700', letterSpacing: -0.6 } },
  } as unknown as Theme;
}
