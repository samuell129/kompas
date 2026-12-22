import { renderHook } from '@testing-library/react-native';
import { Platform } from 'react-native';
import { setTextSize } from '../../src/ui/textSize';
import { pageZoom, useWindowSize } from '../../src/ui/useWindowSize';

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 1440, height: 900, scale: 1, fontScale: 1 }),
}));

const os = Platform.OS;
afterEach(() => {
  setTextSize(100);
  Platform.OS = os;
});

test('bigger text leaves less room: 1440 px at 150 % is a 960 px page', async () => {
  Platform.OS = 'web';
  setTextSize(150);
  const { result } = await renderHook(() => useWindowSize());
  expect(result.current).toMatchObject({ width: 960, height: 600 });
  expect(pageZoom()).toBe(1.5);
});

test('100 % is the window as it is, and a phone app is never divided', async () => {
  Platform.OS = 'web';
  const web = await renderHook(() => useWindowSize());
  expect(web.result.current.width).toBe(1440);
  Platform.OS = 'ios';
  setTextSize(150);
  const ios = await renderHook(() => useWindowSize());
  expect(ios.result.current.width).toBe(1440);
});
