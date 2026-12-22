// A row pulled with a finger: far enough or fast enough does it, anything less brings the row back.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { Pressable, Text } from 'react-native';
import { SwipeRow, type SwipeAction } from '../../src/ui/SwipeRow';

jest.mock('@react-native/assets-registry/registry', () => ({ getAssetByID: () => undefined }), { virtual: true });
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: Root;
const done = jest.fn(async () => true);
const del = jest.fn(async () => true);
const opened = jest.fn();

beforeEach(async () => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  window.matchMedia = (() => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined })) as never;
  jest.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 300, height: 50 } as DOMRect);
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
  await show();
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  jest.restoreAllMocks();
  jest.useRealTimers();
});
const show = (left: Partial<SwipeAction> = {}) =>
  act(async () =>
    root.render(
      <SwipeRow
        right={{ label: 'Done', icon: ['a', 'a'], color: '#13773a', run: done }}
        left={{ label: 'Delete', icon: ['b', 'b'], color: '#c80014', run: del, ...left }}
      >
        <Pressable accessibilityLabel="Open" onPress={opened}>
          <Text>Pay invoice</Text>
        </Pressable>
      </SwipeRow>,
    ),
  );
const row = () => host.querySelector<HTMLElement>('[data-testid=swipe-row]')!;
const under = () => host.querySelector<HTMLElement>('[data-testid=swipe-action]');
const open = () => host.querySelector<HTMLElement>('[aria-label=Open]')!;

let clock = 1000;
const send = (type: string, x: number, y: number, more: object = {}) => {
  const e = new Event(type, { bubbles: true, cancelable: true });
  Object.assign(e, { clientX: x, clientY: y, pointerId: 1, pointerType: 'touch', isPrimary: true, altKey: false, ...more });
  Object.defineProperty(e, 'timeStamp', { value: clock });
  open().dispatchEvent(e);
};
/** A pull of dx, dy in `ms`, in ten steps; `lift` false leaves the finger down. */
const pull = (dx: number, dy = 0, ms = 500, { x = 150, end = 'pointerup', more = {} }: { x?: number; end?: string; more?: object } = {}) =>
  act(async () => {
    send('pointerdown', x, 20, more);
    for (let i = 1; i <= 10; i++) {
      clock += ms / 10;
      send('pointermove', x + (dx * i) / 10, 20 + (dy * i) / 10, more);
    }
    if (end) send(end, x + dx, 20 + dy, more);
  });
const pass = async (ms = 2000) => {
  for (let i = 0; i < ms; i += 100) await act(async () => void jest.advanceTimersByTime(100));
};

test('far to the right is Done, far to the left is Delete, each once', async () => {
  await pull(140);
  await pass();
  expect(done).toHaveBeenCalledTimes(1);
  await pull(-140);
  await pass();
  expect(del).toHaveBeenCalledTimes(1);
  expect(done).toHaveBeenCalledTimes(1);
});

test('a short slow pull brings the row back; a fast one counts', async () => {
  await pull(80, 0, 900);
  await pass();
  expect(done).not.toHaveBeenCalled();
  expect(under()).toBeNull();
  await pull(80, 0, 80);
  await pass();
  expect(done).toHaveBeenCalledTimes(1);
});

test('up and down, a mouse, the edge of the screen and a pull the system takes away do nothing', async () => {
  await pull(130, 200);
  await pull(200, 0, 500, { more: { pointerType: 'mouse' } });
  await pull(200, 0, 500, { x: 10 });
  await pull(200, 0, 500, { end: 'pointercancel' });
  await pass();
  expect(done).not.toHaveBeenCalled();
  expect(under()).toBeNull();
});

test('the press that ends a pull opens nothing, the next one does', async () => {
  await pull(60, 0, 900);
  await act(async () => void send('click', 210, 20));
  expect(opened).not.toHaveBeenCalled();
  await pass();
  clock += 1000;
  await act(async () => void send('click', 150, 20));
  expect(opened).toHaveBeenCalledTimes(1);
});

test('what it will do shows under the row while it is pulled', async () => {
  await pull(140, 0, 500, { end: '' });
  expect(under()!.textContent).toBe('Done');
  await act(async () => void send('pointercancel', 0, 0));
  await pass();
  expect(under()).toBeNull();
});

test('one that failed comes back; one that only asks goes back to its place first', async () => {
  done.mockResolvedValueOnce(false);
  await pull(140);
  await pass();
  expect(row().style.height).toBe('');
  expect(under()).toBeNull();
  await show({ asks: true });
  await pull(-140);
  expect(del).toHaveBeenCalledTimes(1); // at once, the row does not fly out
  expect(under()).toBeNull();
});
