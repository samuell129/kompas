// The filters' swiping row: an open list gets room below its pill, and a pill chosen off the screen moves into view.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { Dropdown } from '../../src/ui/Dropdown';
import { FilterChip } from '../../src/ui/FilterChip';
import { FilterStrip } from '../../src/ui/FilterStrip';

jest.mock('@react-native/assets-registry/registry', () => ({ getAssetByID: () => undefined }), { virtual: true });
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: Root;
const strip = () => host.querySelector<HTMLElement>('[data-testid=filter-strip]')!;
const show = (chosen?: string) =>
  act(async () =>
    root.render(
      <FilterStrip chosen={chosen}>
        <FilterChip label="All" selected={!chosen} onPress={() => undefined} />
        <FilterChip label="Work" selected={chosen === 'work'} onPress={() => undefined} />
        <Dropdown label="Any" active={false} value="a" onChange={() => undefined} items={['a', 'b', 'c'].map((v) => ({ value: v, label: v }))} />
      </FilterStrip>,
    ),
  );

beforeEach(async () => {
  jest.useFakeTimers();
  window.matchMedia = (() => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined })) as never;
  // The row is 300 wide; "Work" stands at 320 to 380, outside it.
  jest.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const [left, right] = this === strip() ? [0, 300] : /Work/.test(this.textContent ?? '') ? [320, 380] : [16, 80];
    return { left, right, top: 0, bottom: 32, width: right - left, height: 32 } as DOMRect;
  });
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

test('a pill chosen off the screen moves into view', async () => {
  expect(strip().scrollLeft).toBe(0);
  await show('work');
  expect(strip().scrollLeft).toBeGreaterThanOrEqual(80);
});

test('an open list gets room below, taken back from the page, until it is closed', async () => {
  const room = () => parseFloat(strip().style.marginBottom);
  const closed = room();
  const pill = [...host.querySelectorAll<HTMLElement>('[role=button],button')].find((x) => /Any/.test(x.textContent ?? ''))!;
  await act(async () => pill.click());
  expect(closed - room()).toBeGreaterThanOrEqual(3 * 34);
  await act(async () => pill.click());
  await act(async () => jest.runAllTimers());
  expect(room()).toBe(closed);
});
