import { runs, smooth, trendScale, type Point } from '../../src/fitness/trend';

test('the scale: whole steps around the values, also for one value and for zero', () => {
  expect(trendScale([76.7, 78.4])).toEqual({ low: 76, high: 79 });
  expect(trendScale([5.2, 8.6])).toEqual({ low: 5, high: 9 });
  expect(trendScale([84])).toEqual({ low: 83, high: 85 });
  expect(trendScale([0])).toEqual({ low: 0, high: 1 });
  const wide = trendScale([60, 95]);
  expect(wide.low).toBeLessThanOrEqual(60);
  expect(wide.high).toBeGreaterThanOrEqual(95);
});

test('runs of days that follow each other', () => {
  expect(runs([null, 1, 2, null, 0, null, null])).toEqual([[1, 2], [4]]);
  expect(runs([null, null])).toEqual([]);
});

test('the smooth line never goes above or below the points, and one point is no line', () => {
  const p: Point[] = [[0, 10], [10, 10], [20, 90], [30, 90], [40, 12]];
  const ys = (smooth(p).match(/-?[\d.]+ -?[\d.]+/g) ?? []).map((q) => Number(q.split(' ')[1]));
  expect(Math.min(...ys)).toBeGreaterThanOrEqual(10);
  expect(Math.max(...ys)).toBeLessThanOrEqual(90);
  expect(smooth([[3, 4]])).toBe('M3.0 4.0');
});
