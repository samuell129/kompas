import { partColumns, quickColumns, rowsOf } from '../../src/areas/tileGrid';

test('part pictures always fill their rows: one row on a computer, 3 or 2 to a row on the phone', () => {
  expect(partColumns(6, false)).toBe(6);
  expect(partColumns(4, false)).toBe(4);
  expect(partColumns(6, true)).toBe(3);
  expect(partColumns(4, true)).toBe(2);
});

test('the period tiles go two to a row on the phone', () => {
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
