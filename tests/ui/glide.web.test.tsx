// The highlight of a switch and of the phone bar travels to the chosen option; a menu goes back into its button.
import { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { View } from 'react-native';
import { Dropdown } from '../../src/ui/Dropdown';
import { Segmented } from '../../src/ui/controls';
import { SHRINK_MS } from '../../src/ui/motion';
import { useGlide } from '../../src/ui/useGlide';

jest.mock('@react-native/assets-registry/registry', () => ({ getAssetByID: () => undefined }), { virtual: true });
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const system = (reduce: boolean) => {
  window.matchMedia = ((q: string) => ({
    matches: reduce && q.includes('reduced-motion'),
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  })) as never;
};
// jsdom has no layout: a row is 200 wide and its options stand beside each other, 100 each.
let hidden = false;
beforeEach(() => {
  system(false);
  hidden = false;
  jest.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const option = this.getAttribute('role') === 'radio' || this.hasAttribute('data-option');
    const before = [...(this.parentElement?.children ?? [])].filter((x) => x.getAttribute('data-testid') !== 'glide');
    const left = option ? before.indexOf(this) * 100 : 0;
    const width = hidden ? 0 : option ? 100 : 200;
    return { left, top: 0, width, height: hidden ? 0 : 40, right: left + width, bottom: 40, x: left, y: 0 } as DOMRect;
  });
});
afterEach(() => jest.restoreAllMocks());

const show = async (ui: React.ReactElement) => {
  const host = document.body.appendChild(document.createElement('div'));
  const root = createRoot(host);
  await act(async () => root.render(ui));
  const glide = () => host.querySelector<HTMLElement>('[data-testid=glide]')!;
  return { host, glide, again: (x: React.ReactElement) => act(async () => root.render(x)), close: () => act(async () => root.unmount()) };
};
const label = (l: string) => document.querySelector<HTMLElement>(`[aria-label="${l}"]`);
const press = (el: HTMLElement) => act(async () => el.click());
const css = (e: Element) => getComputedStyle(e);
const frames = () => act(async () => void (await new Promise((r) => setTimeout(r, 60))));

const OPTIONS = [
  { value: 'board', label: 'Board' },
  { value: 'list', label: 'List' },
] as const;
function View2() {
  const [v, setV] = useState<'board' | 'list'>('board');
  return <Segmented options={OPTIONS} value={v} onChange={setV} />;
}

test('the highlight lies under the chosen option from the start, and travels when another is tapped', async () => {
  const { glide, close } = await show(<View2 />);
  expect(glide().style.left).toBe('0%');
  expect(glide().style.width).toBe('50%');
  expect(css(glide()).transitionDuration || '0s').toMatch(/^0?s?$/); // nothing moves when the page opens
  await press(label('List')!);
  expect(glide().style.left).toBe('50%');
  expect(css(glide()).transitionDuration).toBe('280ms');
  await close();
});

test('with less motion it is there at once', async () => {
  system(true);
  const { glide, close } = await show(<View2 />);
  await press(label('List')!);
  expect(glide().style.left).toBe('50%');
  expect(css(glide()).transitionDuration).not.toBe('280ms');
  await close();
});

function Bar({ on }: { on: number }) {
  const { glide } = useGlide(on, {}, 'test-bar');
  const option = { dataSet: { option: '' } } as object;
  return (
    <View>
      {glide}
      <View {...option} />
      <View {...option} />
    </View>
  );
}

test('a bar that takes the place of another goes on from where that one was lit', async () => {
  const home = await show(<Bar on={0} />);
  const work = await show(<Bar on={1} />);
  expect(work.glide().style.left).toBe('0%');
  await frames();
  expect(work.glide().style.left).toBe('50%');
  expect(css(work.glide()).transitionDuration).toBe('280ms');
  await home.close();
  await work.close();
});

test('no option chosen, or a hidden row: no highlight', async () => {
  const none = await show(<Bar on={-1} />);
  expect(css(none.glide()).display).toBe('none');
  await none.close();
  hidden = true;
  const away = await show(<View2 />);
  expect(css(away.glide()).display).toBe('none');
  await away.close();
});

test.each([
  [false, true],
  [true, false],
])('a closing list (less motion: %s) shrinks back into its button and can no longer be pressed', async (reduce, shrinks) => {
  system(reduce);
  jest.useFakeTimers();
  const onChange = jest.fn();
  const { host, close } = await show(
    <Dropdown label="Any priority" active={false} items={[{ value: 'a', label: 'High' }]} value="b" onChange={onChange} />,
  );
  const list = () => host.querySelector('[data-testid=dropdown-list]');
  await press(label('Any priority ▾')!);
  expect(css(list()!).pointerEvents).not.toBe('none');
  await press(label('High')!);
  expect(onChange).toHaveBeenCalledTimes(1);
  expect(!!list()).toBe(shrinks);
  if (shrinks) {
    expect(list()!.getAttribute('aria-hidden')).toBe('true');
    expect(css(list()!).pointerEvents).toBe('none');
  }
  await act(async () => void jest.advanceTimersByTime(SHRINK_MS));
  expect(list()).toBeNull();
  jest.useRealTimers();
  await close();
});
