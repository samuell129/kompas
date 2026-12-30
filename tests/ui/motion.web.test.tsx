// How the app moves (review of 22 Dec, part 3): one kind of press, a tick that pops, an Undo message that
// comes and goes softly, and none of the movement when the system asks for less motion.
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Text, View } from 'react-native';
import { rowPress, shrink } from '../../src/ui/press';
import { usePop, useStrike } from '../../src/ui/motion';
import { TickCircle } from '../../src/ui/HabitRows';
import { UndoToast } from '../../src/ui/UndoToast';

// react-native-svg asks for it on the web; no picture is drawn here.
jest.mock('@react-native/assets-registry/registry', () => ({ getAssetByID: () => undefined }), { virtual: true });

const system = (reduce: boolean) => {
  window.matchMedia = ((q: string) => ({
    matches: reduce && q.includes('reduced-motion'),
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  })) as never;
};
beforeEach(() => system(false));

const show = async (el: React.ReactElement) => {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  await act(async () => root.render(el));
  return { host, again: (x: React.ReactElement) => act(async () => root.render(x)) };
};
const css = (e: Element | null) => getComputedStyle(e as HTMLElement);
const flat = (s: unknown): Record<string, unknown> => Object.assign({}, ...[s].flat(9).filter((x) => x && typeof x === 'object'));

test('a pressed button shrinks a little; with less motion it dims instead', () => {
  expect(flat(shrink(true)).transform).toEqual([{ scale: 0.97 }]);
  expect(flat(shrink(true)).opacity).toBeUndefined();
  expect(flat(shrink(false)).transform).toBeUndefined();
  system(true);
  expect(flat(shrink(true))).toMatchObject({ opacity: 0.6 });
  expect(flat(shrink(true)).transform).toBeUndefined();
});

test('a pressed row gets a soft rounded patch, a little larger than the row; a menu line stays inside its menu', () => {
  expect(flat(rowPress(true))).toMatchObject({ borderRadius: 4, boxShadow: expect.stringMatching(/^inset .*, 0 0 0 6px/) });
  expect(flat(rowPress(true, 0)).boxShadow).not.toMatch(/6px/);
  expect(flat(rowPress(true, 0)).borderRadius).toBeUndefined();
  expect(flat(rowPress(false)).boxShadow).toBeUndefined();
});

test('a tick pops when it is ticked, not when the page opens with it ticked, and not with less motion', async () => {
  const tick = (checked: boolean) => <TickCircle color="#0066cc" checked={checked} />;
  const open = await show(tick(true));
  expect(css(open.host.firstElementChild).animationName || 'none').toBe('none');
  const a = await show(tick(false));
  await a.again(tick(true));
  expect(css(a.host.firstElementChild).animationName).toMatch(/^r-/);
  await a.again(tick(false));
  expect(css(a.host.firstElementChild).animationName || 'none').toBe('none');
  system(true);
  const b = await show(tick(false));
  await b.again(tick(true));
  expect(css(b.host.firstElementChild).animationName || 'none').toBe('none');
});

test('usePop is off until the value turns on', async () => {
  const seen: unknown[] = [];
  function Probe({ on }: { on: boolean }) {
    seen.push(!!usePop(on));
    return <View />;
  }
  const p = await show(<Probe on={false} />);
  await p.again(<Probe on />);
  expect(seen[0]).toBe(false);
  expect(seen.at(-1)).toBe(true);
});

test('the Undo message moves in, fades before it goes, and still ends on time with Undo working', async () => {
  jest.useFakeTimers();
  const done = jest.fn();
  const { host } = await show(<UndoToast message="Note deleted" onUndo={jest.fn()} onDone={done} ms={5000} />);
  const box = () => css(host.querySelector('[role=alert]'));
  const inName = box().animationName;
  expect(inName).toMatch(/^r-/);
  await act(async () => void jest.advanceTimersByTime(4900));
  expect(box().animationName).not.toBe(inName);
  expect(done).not.toHaveBeenCalled();
  await act(async () => void jest.advanceTimersByTime(100));
  expect(done).toHaveBeenCalledTimes(1);
  jest.useRealTimers();
});

test('a line is drawn through what gets ticked; one that was done already just has it, and so does less motion', async () => {
  const Line = ({ done }: { done: boolean }) => <Text style={useStrike(done)}>Buy oak</Text>;
  const el = (h: HTMLElement) => css(h.firstElementChild);
  const old = await show(<Line done />);
  expect(el(old.host).textDecorationLine || el(old.host).textDecoration).toMatch(/line-through/);
  expect(el(old.host).animationName || 'none').toBe('none');
  const a = await show(<Line done={false} />);
  expect(el(a.host).textDecorationLine || el(a.host).textDecoration || 'none').not.toMatch(/line-through/);
  await a.again(<Line done />);
  expect(el(a.host).animationName).toMatch(/^r-/);
  await a.again(<Line done={false} />);
  expect(el(a.host).animationName || 'none').toBe('none');
  system(true);
  const b = await show(<Line done={false} />);
  await b.again(<Line done />);
  expect(el(b.host).animationName || 'none').toBe('none');
  expect(el(b.host).textDecorationLine || el(b.host).textDecoration).toMatch(/line-through/);
});
