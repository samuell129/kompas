// Phase 6 (docs/mockups/quality-pass.png): text roles meet WCAG on the worst card background.
// The worst backgrounds were measured from the real wallpapers through each scheme's glass
// (64 × 64 samples, darkest/lightest pixel): light cards are never darker than #f3f3f3, dark
// cards never lighter than #2d2d2d. Text needs 4.5:1, icons (rating stars) 3:1.
import { buildTheme, WALLPAPERS } from '../../src/ui/theme';

const lum = (hex: string) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = c.map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a: string, b: string) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

const WORST = { light: '#f3f3f3', dark: '#383b45' } as const; // the real dark glass over the wallpaper goes up to #383b45 (22 Dec)
const theme = (scheme: 'light' | 'dark') =>
  buildTheme({ scheme, wallLight: 'studio', wallDark: 'graphite', reduceTransparency: false, highContrast: false } as never);

describe.each(['light', 'dark'] as const)('%s text roles on the worst card', (scheme) => {
  const t = theme(scheme);
  test.each(['ink', 'mute', 'link', 'danger', 'gain', 'loss'] as const)('%s ≥ 4.5', (role) => {
    expect(contrast(t[role] as string, WORST[scheme])).toBeGreaterThanOrEqual(4.5);
  });
  test('rating stars ≥ 3 (an icon)', () => {
    expect(contrast(t.rating, WORST[scheme])).toBeGreaterThanOrEqual(3);
  });
});

test('the grey date line over Home passes on every wallpaper’s own colour', () => {
  for (const w of WALLPAPERS.filter((x) => !x.image)) expect(contrast(w.onWall2, w.color)).toBeGreaterThanOrEqual(4.5);
});
