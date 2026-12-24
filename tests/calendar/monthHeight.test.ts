// The month grid fills the window down to its bottom edge (owner, 21 Dec: "make calendar higher, use whole screen").
import { CELL_H, fitCellHeight, monthCellHeight } from '../../src/calendar/MonthView';

test('rows share the height left below the grid top, never shorter than the usual cell', () => {
  // 1400 px window, grid starting at 250: (1400 - 250 - 30 head - 130 room below) / 6 rows = 165.
  expect(monthCellHeight(1400, 250, 6)).toBe(165);
  expect(monthCellHeight(1600, 250, 5)).toBe(238);
  expect(monthCellHeight(700, 250, 6)).toBe(CELL_H);
  expect(monthCellHeight(1245, 0, 6)).toBe(CELL_H); // not measured yet
});

// 21 Dec (PC app screenshot): a fixed guess at the room below left an empty band in the PC app.
// The grid now measures its own bottom and the rows take up whatever is left, down to 24 px from the edge.
test('rows grow or shrink by the measured space left under the grid', () => {
  // grid ends at 1100 in a 1240 window: 1240 - 24 - 1100 = 116 px spare over 6 rows = +19 each.
  expect(fitCellHeight(165, 1100, 1240, 6)).toBe(184);
  // grid runs 30 px past the edge: each of 5 rows gives up 11 (1240 - 24 - 1270 = -54, floor of -54/5).
  expect(fitCellHeight(200, 1270, 1240, 5)).toBe(189);
  // already fitted (a few px spare, less than one per row): unchanged, so it never flickers.
  expect(fitCellHeight(184, 1213, 1240, 6)).toBe(184);
  // never shorter than the usual cell.
  expect(fitCellHeight(160, 1400, 1000, 6)).toBe(CELL_H);
});

test("on the PC's sheet the rows go to the sheet's edge and may be lower in a small window", () => {
  expect(monthCellHeight(700, 110, 6, 112)).toBe(112);
  expect(fitCellHeight(112, 886, 900, 6, 15, 112)).toBe(112); // ends one pixel from the edge: settled
  expect(fitCellHeight(150, 860, 900, 5, 15, 112)).toBe(155);
});
