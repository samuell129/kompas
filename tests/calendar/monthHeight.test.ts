// The month grid fills the window down to its bottom edge (owner, 21 Dec: "make calendar higher, use whole screen").
import { CELL_H, monthCellHeight } from '../../src/calendar/MonthView';

test('rows share the height left below the grid top, never shorter than the usual cell', () => {
  // 1400 px window, grid starting at 250: (1400 - 250 - 30 head - 130 room below) / 6 rows = 165.
  expect(monthCellHeight(1400, 250, 6)).toBe(165);
  expect(monthCellHeight(1600, 250, 5)).toBe(238);
  expect(monthCellHeight(700, 250, 6)).toBe(CELL_H);
  expect(monthCellHeight(1245, 0, 6)).toBe(CELL_H); // not measured yet
});
