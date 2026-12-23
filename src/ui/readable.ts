// Colored text (an area, a priority, a habit) in the owner's own colors was as faint as 1.4:1. These keep
// the hue and move it toward black (light) or white (dark) only as far as it takes to read.

type RGB = [number, number, number];

/** The least helpful background behind text: a control's fill (glass2) on a solid card. */
export const WORST_CARD = { light: '#ececec', dark: '#2d2f34' } as const;
const TEXT = 4.5;

const HEX = /^#[0-9a-f]{6}$/i;
const parse = (hex: string): RGB => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as RGB;
const toHex = (c: RGB) => `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
const mix = (from: RGB, to: RGB, share: number) => from.map((v, i) => Math.round(v + (to[i] - v) * share)) as RGB;
const lum = (c: RGB) => {
  const [r, g, b] = c.map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: RGB, b: RGB) => {
  const [x, y] = [lum(a), lum(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

export const contrastOf = (a: string, b: string) => ratio(parse(a), parse(b));
/** `color` laid over `back` at `alpha`. */
export const tintOver = (back: string, color: string, alpha: number) => toHex(mix(parse(back), parse(color), alpha));

const seen = new Map<string, string>();
function shift(key: string, color: string, toward: RGB, back: RGB): string {
  const known = seen.get(key);
  if (known) return known;
  const from = parse(color);
  let out = color;
  for (let share = 0; share <= 1; share += 0.02) {
    const c = mix(from, toward, share);
    if (share) out = toHex(c);
    if (ratio(c, back) >= TEXT) break;
  }
  seen.set(key, out);
  return out;
}

/** `color` as text on a card, or on its own tint (`tint`: how strong) over a card. */
export function readable(color: string, dark: boolean, tint = 0): string {
  if (!HEX.test(color)) return color;
  const back = mix(parse(dark ? WORST_CARD.dark : WORST_CARD.light), parse(color), tint);
  return shift(`${color}|${dark}|${tint}`, color, dark ? [255, 255, 255] : [0, 0, 0], back);
}

/** `color` as a badge under white letters. */
export function underWhite(color: string): string {
  if (!HEX.test(color)) return color;
  return shift(`${color}|white`, color, [0, 0, 0], [255, 255, 255]);
}

/** An icon on a badge of `color`: white, or dark where white is hard to see (under 3:1, a yellow folder). */
export const onBadge = (color: string): '#ffffff' | '#1d1d1f' =>
  HEX.test(color) && contrastOf('#ffffff', color) < 3 ? '#1d1d1f' : '#ffffff';
