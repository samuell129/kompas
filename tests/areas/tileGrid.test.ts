import { partColumns, quickColumns, rowsOf } from '../../src/areas/tileGrid';

test('part tiles always fill their rows: six go 3 × 2, four go 4 × 1 on a computer', () => {
  expect(partColumns(6, false)).toBe(3);
  expect(partColumns(4, false)).toBe(4);
  expect(partColumns(5, false)).toBe(3);
});

test('on the phone part tiles and the period tiles go two to a row', () => {
  expect(partColumns(6, true)).toBe(2);
  expect(quickColumns(true)).toBe(2);
  expect(quickColumns(false)).toBe(4);
});

test('rowsOf cuts a list into rows of n, the last row padded with nulls so every tile keeps its width', () => {
  expect(rowsOf(['a', 'b', 'c', 'd', 'e'], 3)).toEqual([
    ['a', 'b', 'c'],
    ['d', 'e', null],
  ]);
  expect(rowsOf(['a', 'b', 'c', 'd'], 2)).toEqual([
    ['a', 'b'],
    ['c', 'd'],
  ]);
});
