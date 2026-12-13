import { spanColumns, spanWidth } from '../../src/ui/CardGrid';

// The plugin's grid (obsidian_glass vault.css): 12 columns; at 900 px and under, spans 4/5/7/8 take the
// whole row; at 620 px and under, span 6 does too.
test('wide: every span keeps its columns', () => {
  expect([4, 5, 6, 7, 8, 12].map((s) => spanColumns(s, 1200))).toEqual([4, 5, 6, 7, 8, 12]);
});

test('medium (900 px and under): only halves stay side by side', () => {
  expect([4, 5, 6, 7, 8, 12].map((s) => spanColumns(s, 900))).toEqual([12, 12, 6, 12, 12, 12]);
});

test('narrow (620 px and under): one column', () => {
  expect([4, 6, 8].map((s) => spanColumns(s, 620))).toEqual([12, 12, 12]);
});

test('width: columns plus the gaps they cover', () => {
  // 12 columns of 100 with 11 gaps of 14 = 1354
  expect(spanWidth(6, 1354, 14)).toBe(6 * 100 + 5 * 14);
  expect(spanWidth(12, 1354, 14)).toBe(1354);
});

test('before the grid is measured, a card takes the whole row', () => {
  expect(spanWidth(4, 0, 14)).toBe('100%');
});
