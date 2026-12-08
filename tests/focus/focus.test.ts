import { FOCUS_MS, minutesToAdd, pause, remaining, resume, shift, start, withAdded } from '../../src/focus/focus';

const MIN = 60_000;
const t0 = 1_000_000;

test('start runs 25 minutes', () => {
  const s = start('a', 'Write', t0);
  expect(FOCUS_MS).toBe(25 * MIN);
  expect(remaining(s, t0)).toBe(25 * MIN);
  expect(remaining(s, t0 + 30 * MIN)).toBe(0);
});

test('remaining after a pause and a resume', () => {
  let s = start('a', 'Write', t0);
  s = pause(s, t0 + 5 * MIN);
  expect(remaining(s, t0 + 60 * MIN)).toBe(20 * MIN); // paused: the clock does not move
  s = resume(s, t0 + 60 * MIN);
  expect(remaining(s, t0 + 62 * MIN)).toBe(18 * MIN);
});

test('shift -5 never goes below 0', () => {
  let s = start('a', 'Write', t0);
  s = shift(s, -5, t0 + 22 * MIN); // 3 min left
  expect(remaining(s, t0 + 22 * MIN)).toBe(0);
  s = shift(s, 5, t0 + 22 * MIN);
  expect(remaining(s, t0 + 22 * MIN)).toBe(5 * MIN);
  const p = shift(pause(start('a', 'Write', t0), t0), 5, t0);
  expect(remaining(p, t0 + 99 * MIN)).toBe(30 * MIN);
});

test('minutesToAdd counts whole minutes once: 12.5 min run → 12, then 0 again', () => {
  let s = start('a', 'Write', t0);
  const at = t0 + 12.5 * MIN;
  expect(minutesToAdd(s, at)).toBe(12);
  s = withAdded(s, 12);
  expect(minutesToAdd(s, at)).toBe(0);
});

test('paused time and time after the end are not counted', () => {
  let s = start('a', 'Write', t0);
  s = pause(s, t0 + 10 * MIN);
  s = resume(s, t0 + 50 * MIN); // 15 min left
  expect(minutesToAdd(s, t0 + 55 * MIN)).toBe(15);
  expect(minutesToAdd(s, t0 + 500 * MIN)).toBe(25); // ran out at t0 + 65 min
});
