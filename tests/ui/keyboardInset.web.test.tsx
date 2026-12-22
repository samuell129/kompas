// The keyboard's height is read anew each time: a height left from before would push the text away.
import { act, renderHook } from '@testing-library/react-native';
import { useKeyboardInset } from '../../src/ui/keyboardInset';

test('follows the keyboard, and starts from nothing when typing starts again', async () => {
  const vv = Object.assign(new EventTarget(), { height: 440, offsetTop: 0, scale: 1 });
  Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true });
  Object.defineProperty(document.documentElement, 'clientHeight', { value: 812, configurable: true });
  const seen: number[] = [];
  const Hook = ({ on }: { on: boolean }) => {
    const h = useKeyboardInset(on);
    seen.push(h);
    return h;
  };
  const { result, rerender } = await renderHook(Hook, { initialProps: { on: true } });
  expect(result.current).toBe(372);
  await rerender({ on: false });
  vv.height = 812;
  seen.length = 0;
  await rerender({ on: true });
  expect(Math.max(...seen)).toBe(0);
  vv.height = 500;
  await act(async () => void vv.dispatchEvent(new Event('resize')));
  expect(result.current).toBe(312);
});
