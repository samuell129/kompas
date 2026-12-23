import { Platform, Text } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { PcFrame } from '../../src/ui/PcFrame';

const mockNavigate = jest.fn();
let mockState: object;
jest.mock('expo-router', () => ({
  router: { navigate: (h: string) => mockNavigate(h) },
  useRootNavigationState: () => mockState,
}));
jest.mock('../../src/ui/webAppInsets', () => ({ useWebAppInsets: () => ({ top: 0, bottom: 0 }) }));
jest.mock('../../src/ui/WallpaperScene', () => ({ WallpaperScene: ({ children }: { children: React.ReactNode }) => children }));
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 390, height: 800, scale: 1, fontScale: 1 }),
}));

// PcFrame draws the web frame only on the web.
beforeAll(() => {
  Platform.OS = 'web';
});
afterAll(() => {
  Platform.OS = 'ios';
});

const nav = { canGoBack: () => true, goBack: jest.fn() };
const frame = (screenName: string) => {
  mockState = {
    index: 1,
    routes: [
      { key: 't', name: '(tabs)' },
      { key: 'p', name: screenName },
    ],
  };
  return (
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 800 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
      <PcFrame screen={screenName} routeKey="p" navigation={nav}>
        <Text>page</Text>
      </PcFrame>
    </SafeAreaProvider>
  );
};

test('on the phone, Personal and Work are tabs: the bar stays, with no back pill', async () => {
  await render(frame('personal'));
  const tabs = screen.getAllByRole('link');
  expect(tabs.map((t) => t.props.accessibilityLabel)).toEqual(['Home', 'Personal', 'Work', 'Collections', 'Calendar']);
  expect(screen.getByRole('link', { name: 'Personal' }).props.accessibilityState).toEqual({ selected: true });
  expect(screen.queryByRole('button', { name: /^Back to/ })).toBeNull();
  await fireEvent.press(screen.getByRole('link', { name: 'Collections' }));
  expect(mockNavigate).toHaveBeenLastCalledWith('/collections');
  await fireEvent.press(screen.getByRole('link', { name: 'Home' }));
  expect(mockNavigate).toHaveBeenLastCalledWith('/');
});

test('a list page keeps the bar and its way back; the bar shows where it belongs', async () => {
  await render(frame('tasks'));
  expect(screen.getAllByRole('link')).toHaveLength(5);
  expect(screen.getByRole('link', { name: 'Home' }).props.accessibilityState).toEqual({ selected: true });
  expect(screen.getByRole('button', { name: /^Back to/ })).toBeTruthy();
});

test('a collection has the bar, with Collections lit, and no back pill', async () => {
  await render(frame('food'));
  expect(screen.getByRole('link', { name: 'Collections' }).props.accessibilityState).toEqual({ selected: true });
  expect(screen.queryByRole('button', { name: /^Back to/ })).toBeNull();
});

test('a page for one thing (a task) keeps the back pill and no tab bar', async () => {
  await render(frame('task/[id]'));
  expect(screen.queryAllByRole('link')).toHaveLength(0);
  expect(screen.getByRole('button', { name: /^Back to/ })).toBeTruthy();
});
