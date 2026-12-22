// A chart you slide over: finger, mouse and keyboard pick a place, and let go of it.
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { ChartSlide, keyTo, nearest } from '../../src/ui/ChartSlide';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let host: HTMLElement;
let root: Root;
let picks: number[];
const has = (i: number) => i !== 3; // the fourth place has no value

function Chart() {
  const [picked, setPicked] = useState(-1);
  return (
    <ChartSlide
      label="Months"
      count={10}
      picked={picked}
      has={has}
      valueText={picked < 0 ? 'now' : `place ${picked}`}
      onPick={(i) => {
        picks.push(i);
        setPicked(i);
      }}
    >
      {null}
    </ChartSlide>
  );
}
beforeEach(async () => {
  picks = [];
  jest.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ left: 100, top: 0, width: 200, height: 50 } as DOMRect);
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
  await act(async () => root.render(<Chart />));
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  jest.restoreAllMocks();
});
const chart = () => host.querySelector<HTMLElement>('[role=slider]')!;
const text = () => chart().getAttribute('aria-valuetext');
const send = (type: string, x: number, pointerType = 'touch', to: Element = chart()) =>
  act(async () => {
    const e = new MouseEvent(type, { clientX: x, bubbles: true, cancelable: true });
    Object.defineProperty(e, 'pointerType', { value: pointerType });
    to.dispatchEvent(e);
  });
const press = (key: string, more = {}) =>
  act(async () => void chart().dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...more })));

test('a finger picks the place under it, keeps it when it lifts, and a touch elsewhere lets go', async () => {
  expect(text()).toBe('now');
  await send('pointerdown', 115);
  expect(text()).toBe('place 0');
  await send('pointermove', 295);
  expect(text()).toBe('place 9');
  await send('pointerleave', 400);
  expect(text()).toBe('place 9');
  await send('pointerdown', 0, 'touch', document.body);
  expect(text()).toBe('now');
});

test('a place without a value gives the nearest one', async () => {
  await send('pointerdown', 176);
  expect(text()).toBe('place 4');
  await send('pointermove', 164);
  expect(text()).toBe('place 2');
});

test('a touch that turns into scrolling changes nothing', async () => {
  await send('pointerdown', 115);
  await send('pointerdown', 255);
  await send('pointercancel', 255);
  expect(text()).toBe('place 0');
});

test('a mouse lets go when it leaves', async () => {
  await send('pointermove', 115, 'mouse');
  expect(text()).toBe('place 0');
  await send('pointerleave', 400, 'mouse');
  expect(text()).toBe('now');
});

test('the same place again tells nothing new', async () => {
  await send('pointermove', 115);
  await send('pointermove', 117);
  expect(picks).toEqual([0]);
});

test('arrow keys start at the last place and pass over an empty one; Escape lets go; Alt+arrow stays the browser’s', async () => {
  await press('ArrowLeft', { altKey: true });
  expect(text()).toBe('now');
  await press('ArrowLeft');
  expect(text()).toBe('place 9');
  for (let i = 0; i < 6; i++) await press('ArrowLeft');
  expect(text()).toBe('place 2');
  await press('Home');
  await press('ArrowLeft');
  expect(text()).toBe('place 0');
  await press('Escape');
  expect(text()).toBe('now');
});

test('nearest and keyTo on their own', () => {
  expect(nearest(5, 10, () => false)).toBe(-1);
  expect(nearest(-4, 10, () => true)).toBe(0);
  expect(nearest(40, 10, () => true)).toBe(9);
  expect(keyTo('Tab', 2, 10, has)).toBeNull();
  expect(keyTo('Escape', -1, 10, has)).toBeNull(); // so Escape still closes what is around it
  expect(keyTo('End', 2, 10, (i) => i < 8)).toBe(7);
  expect(keyTo('ArrowRight', 9, 10, has)).toBe(9);
});
