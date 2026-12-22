// The ring on the web: the drawing library drops an onClick, so a slice must really answer a press.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { SpendingRing } from '../../src/money/charts';

jest.mock('@react-native/assets-registry/registry', () => ({ getAssetByID: () => undefined }), { virtual: true });
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('../../src/auth', () => ({ auth: {} }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: Root;
const errors = jest.fn();
beforeEach(async () => {
  window.matchMedia = (() => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined })) as never;
  jest.spyOn(console, 'error').mockImplementation(errors);
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
  await act(async () =>
    root.render(
      <SpendingRing
        spending={[
          { category: 'Bydlení', spent: 750 },
          { category: 'Jídlo', spent: 250 },
        ]}
      />,
    ),
  );
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  jest.restoreAllMocks();
});
const middle = () => host.querySelector('[role=img]')!.getAttribute('aria-label')!.replace(/\s/g, ' ');
const slice = (i: number) => host.querySelectorAll('[data-testid=slice]')[i];
const send = (type: string, to: Element, pointerType?: string) =>
  act(async () => {
    const e = new MouseEvent(type, { bubbles: true, cancelable: true });
    if (pointerType) Object.defineProperty(e, 'pointerType', { value: pointerType });
    to.dispatchEvent(e);
  });

test('a press on a slice shows it, a second one brings the total back, and so does a press elsewhere', async () => {
  expect(middle()).toBe('1 000 Kč spent');
  await send('click', slice(1));
  expect(middle()).toBe('Food 250 Kč, 25 %');
  await send('click', slice(1));
  expect(middle()).toBe('1 000 Kč spent');
  await send('click', slice(0));
  expect(middle()).toBe('Housing 750 Kč, 75 %');
  await send('pointerdown', document.body);
  expect(middle()).toBe('1 000 Kč spent');
  expect(errors).not.toHaveBeenCalled(); // no "Unknown event handler"
});

test('a mouse over a slice shows it; the pretend mouse after a touch does not', async () => {
  await send('pointerover', slice(1), 'touch');
  expect(middle()).toBe('1 000 Kč spent');
  await send('pointerover', slice(1), 'mouse');
  expect(middle()).toBe('Food 250 Kč, 25 %');
});
