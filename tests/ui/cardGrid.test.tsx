import { spanColumns, spanWidth } from '../../src/ui/CardGrid';

// The daily note's breakpoint (owner, 2026-12-14): from 861 px of window cards sit side by side at
// their spans; under it every card takes the whole row.
test('wide window (861 px and up): every span keeps its columns', () => {
  expect([4, 5, 6, 7, 8, 12].map((s) => spanColumns(s, 861))).toEqual([4, 5, 6, 7, 8, 12]);
  expect([4, 5, 6, 7, 8, 12].map((s) => spanColumns(s, 1400))).toEqual([4, 5, 6, 7, 8, 12]);
});

test('phone window (under 861 px): one column, halves too', () => {
  expect([4, 5, 6, 7, 8, 12].map((s) => spanColumns(s, 860))).toEqual([12, 12, 12, 12, 12, 12]);
});

test('width: columns plus the gaps they cover', () => {
  // 12 columns of 100 with 11 gaps of 14 = 1354
  expect(spanWidth(6, 1354, 1400, 14)).toBe(6 * 100 + 5 * 14);
  expect(spanWidth(12, 1354, 1400, 14)).toBe(1354);
});

test('the window, not the grid, decides: a narrow grid in a wide window keeps its spans', () => {
  expect(spanWidth(6, 674, 1000, 14)).toBe(6 * ((674 - 11 * 14) / 12) + 5 * 14);
});

test('before the grid is measured, a card takes the whole row', () => {
  expect(spanWidth(4, 0, 1400, 14)).toBe('100%');
});
