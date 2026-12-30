import { keepIn, swipeTo, zoomAt } from '../../src/files/picture';

const box = { width: 400, height: 600, imageWidth: 400, imageHeight: 300 };

test('a swipe goes on when it is long or quick, stays when short, and never past the first or the last', () => {
  expect(swipeTo({ dx: -200, ms: 600, width: 400, index: 0, count: 3 })).toBe(1);
  expect(swipeTo({ dx: -40, ms: 60, width: 400, index: 0, count: 3 })).toBe(1);
  expect(swipeTo({ dx: -60, ms: 600, width: 400, index: 0, count: 3 })).toBe(0);
  expect(swipeTo({ dx: 200, ms: 600, width: 400, index: 1, count: 3 })).toBe(0);
  expect(swipeTo({ dx: 300, ms: 100, width: 400, index: 0, count: 3 })).toBe(0);
  expect(swipeTo({ dx: -300, ms: 100, width: 400, index: 2, count: 3 })).toBe(2);
});

test('zooming keeps the point under the finger where it is', () => {
  const v = zoomAt({ scale: 1, x: 0, y: 0 }, 2, { x: 100, y: 50 });
  expect(v).toEqual({ scale: 2, x: -100, y: -50 });
  expect((100 - v.x) / v.scale).toBe(100);
});

test('a picture never leaves its frame, and is not made smaller than the frame or larger than five times', () => {
  expect(keepIn({ scale: 2, x: 900, y: 900 }, box)).toEqual({ scale: 2, x: 200, y: 0 });
  expect(keepIn({ scale: 0.5, x: 30, y: 9 }, box)).toEqual({ scale: 1, x: 0, y: 0 });
  expect(keepIn({ scale: 9, x: 0, y: 0 }, box).scale).toBe(5);
});
