import { landing, moved, places } from '../../src/ui/reorderMath';

const col = (...h: number[]) => {
  let top = 0;
  return h.map((height) => {
    const b = { left: 0, top, width: 300, height };
    top += height + 10;
    return b;
  });
};

test('it lands where its middle is nearest, also among cards of different heights', () => {
  const b = col(50, 50, 50, 50);
  expect(landing(b, 3, 0, -185)).toBe(0);
  expect(landing(b, 0, 0, 25)).toBe(0);
  expect(landing(b, 0, 0, 35)).toBe(1);
  expect(landing(col(400, 50, 50), 0, 0, 200)).toBe(1);
});

test('the others make room: in a column by its height, in a grid by taking the next place', () => {
  const b = col(100, 50, 50);
  expect(places(b, 0, 2).map((p) => p.top)).toEqual([120, 0, 60]);
  expect(places(b, 2, 0).map((p) => p.top)).toEqual([60, 170, 0]);
  const grid = [0, 1, 2, 3].map((i) => ({ left: (i % 2) * 310, top: Math.floor(i / 2) * 110, width: 300, height: 100 }));
  expect(places(grid, 3, 0).map((p) => [p.left, p.top])).toEqual([
    [310, 0],
    [0, 110],
    [310, 110],
    [0, 0],
  ]);
  expect(landing(grid, 0, 300, 100)).toBe(3);
});

test('moved puts one item elsewhere and keeps the order of the rest; past the end it stops', () => {
  expect(moved(['a', 'b', 'c', 'd'], 3, -3)).toEqual(['d', 'a', 'b', 'c']);
  expect(moved(['a', 'b', 'c'], 0, 9)).toEqual(['b', 'c', 'a']);
  expect(moved(['a', 'b'], -1, 1)).toEqual(['a', 'b']);
});
