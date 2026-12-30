// Lines are dragged by their handle; the same handle moves them with the arrow keys or a menu, so nobody has to drag.
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { Text } from 'react-native';
import { Grip, ReorderGroup, ReorderRow } from '../../src/ui/Reorder';
import { moved } from '../../src/ui/reorderMath';

jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
let host: HTMLDivElement;
let root: Root;
const drops = jest.fn();
function List() {
  const [ids, setIds] = useState(['a', 'b', 'c', 'd']);
  return (
    <ReorderGroup
      onMove={(id, by) => {
        drops(id, by);
        setIds((now) => moved(now, now.indexOf(id), by));
      }}
    >
      {ids.map((id, i) => (
        <ReorderRow key={id} id={id}>
          <Text testID="name">{id}</Text>
          <Grip id={id} name={id.toUpperCase()} first={i === 0} last={i === ids.length - 1} />
        </ReorderRow>
      ))}
    </ReorderGroup>
  );
}
const order = () => [...host.querySelectorAll('[data-testid=name]')].map((x) => x.textContent).join('');
const grip = (n: string) => host.querySelector(`[aria-label="Move ${n}"]`) as HTMLElement;
const row = (n: string) => grip(n).closest('[data-testid=reorder-row]') as HTMLElement;
const fire = (el: EventTarget, type: string, y: number, more = {}) =>
  act(async () => {
    const e = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: 10, clientY: y, button: 0 });
    Object.assign(e, { pointerId: 1, pointerType: 'touch', isPrimary: true }, more);
    Object.defineProperty(e, 'pointerId', { value: 1 });
    el.dispatchEvent(e);
  });
const wait = (ms: number) => act(async () => new Promise((r) => setTimeout(r, ms)));

/** The lines are back in the page's own hands (a busy computer takes longer). */
const settled = async () => {
  for (let n = 0; n < 60 && host.querySelector('[data-testid=reorder-row][style*=transform]'); n++) await wait(50);
};

beforeEach(async () => {
  window.matchMedia = (() => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined })) as never;
  drops.mockReset();
  host = document.createElement('div');
  document.body.appendChild(host);
  // jsdom lays nothing out: each row is 50 high, by its place in the page.
  jest.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const all = [...host.querySelectorAll('[data-testid=reorder-row]')];
    const i = all.findIndex((r) => r === this || r.contains(this));
    return { left: 0, top: i * 50, width: 300, height: 50, right: 300, bottom: i * 50 + 50, x: 0, y: i * 50, toJSON: () => ({}) };
  });
  root = createRoot(host);
  await act(async () => root.render(<List />));
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  jest.restoreAllMocks();
});

test('dragging the last line to the top is one move, the others make room meanwhile, and no menu opens', async () => {
  await fire(grip('D'), 'pointerdown', 175);
  await fire(document, 'pointermove', 100);
  expect(row('D').style.transform).toContain('-75px');
  expect(row('C').style.transform).toContain('50px');
  await fire(document, 'pointermove', 20);
  expect(row('A').style.transform).toContain('50px');
  await fire(document, 'pointerup', 20);
  await act(async () => grip('D').click());
  await settled();
  expect(order()).toBe('dabc');
  expect(drops.mock.calls).toEqual([['d', -3]]);
  expect(document.querySelector('[role=menu]')).toBeNull();
  expect(['A', 'B', 'C', 'D'].map((n) => row(n).style.transform)).toEqual(['', '', '', '']);
});

test('Escape in the middle, or the finger taken away by the system, leaves everything as it was', async () => {
  for (const stop of ['key', 'cancel']) {
    await fire(grip('A'), 'pointerdown', 25);
    await fire(document, 'pointermove', 160);
    if (stop === 'key') await act(async () => void document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    else await fire(document, 'pointercancel', 160);
    await settled();
    expect(order()).toBe('abcd');
    expect(row('A').style.transform).toBe('');
  }
  expect(drops).not.toHaveBeenCalled();
});

test('a tap offers Move up and Move down; the arrow keys move it and it keeps the focus', async () => {
  await fire(grip('B'), 'pointerdown', 75);
  await fire(document, 'pointerup', 76);
  await act(async () => grip('B').click());
  const items = [...document.querySelectorAll('[role=menuitem]')] as HTMLElement[];
  // Over the page: inside the card the next line would lie on it, and the card would cut it off.
  expect(host.contains(items[0])).toBe(false);
  expect(items.map((x) => x.getAttribute('aria-label'))).toEqual(['Move up', 'Move down']);
  await act(async () => items[1].click());
  expect(order()).toBe('acbd');
  grip('B').focus();
  await act(async () => void grip('B').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true })));
  expect(order()).toBe('acdb');
  expect(document.activeElement).toBe(grip('B'));
  await act(async () => void grip('B').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true })));
  expect(order()).toBe('acdb');
});
