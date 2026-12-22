// Phase 6 (docs/mockups/quality-pass.png): text roles meet WCAG on the worst card background.
// Cards are solid (A3, 22 Dec 2026), so the worst background is a control's fill on a card (WORST_CARD).
// Text needs 4.5:1, icons (rating stars) 3:1.
import { WORST_CARD } from '../../src/ui/readable';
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

const WORST = WORST_CARD;

/** An rgba() or hex colour laid over a hex one. */
const over = (top: string, back: string) => {
  const n = top.startsWith('#') ? [1, 3, 5].map((i) => parseInt(top.slice(i, i + 2), 16)) : top.match(/[\d.]+/g)!.map(Number);
  const a = n[3] ?? 1;
  const b = [1, 3, 5].map((i) => parseInt(back.slice(i, i + 2), 16));
  return `#${b.map((v, i) => Math.round(n[i] * a + v * (1 - a)).toString(16).padStart(2, '0')).join('')}`;
};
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

test.each(['light', 'dark'] as const)('%s: WORST_CARD is the fill of a control on a card', (scheme) => {
  const t = theme(scheme);
  expect(over(t.glass2, t.solidCard)).toBe(WORST_CARD[scheme]);
});

// The hardest photo there is: all black in light mode, all white in dark mode.
describe.each([
  ['light', '#000000'],
  ['dark', '#ffffff'],
] as const)('%s over the hardest photo', (scheme, photo) => {
  const t = buildTheme({ scheme, wallLight: 'custom-light', wallDark: 'custom-dark', customLight: 'x', customDark: 'x' });
  const wall = over(t.wall.scrim!, photo);
  test.each(['onWall', 'onWall2', 'onWallLink', 'onWallDanger'] as const)('%s ≥ 4.5 on the page', (role) => {
    expect(contrast(t[role], wall)).toBeGreaterThanOrEqual(4.5);
  });
  test.each(['ink', 'mute'] as const)('%s ≥ 4.5 on a floating bar', (role) => {
    expect(contrast(t[role], over(t.glass, wall))).toBeGreaterThanOrEqual(4.5);
  });
});

test.each(['light', 'dark'] as const)('%s: button text on the page and on a bar without a photo', (scheme) => {
  const t = theme(scheme);
  expect(contrast(t.ink, t.control)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(t.danger, t.control)).toBeGreaterThanOrEqual(4.5);
});
