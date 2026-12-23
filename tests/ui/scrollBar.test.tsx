// PC: a thin scroll bar at the window's edge, with its room always kept, so a long and a short page are the
// same width (owner, 23 Dec 2026). The ⋮ button stays clear of it (owner, 21 Dec).
import { Platform, StyleSheet, Text } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { MENU_BUTTON, MENU_GUTTER, MENU_RIGHT } from '../../src/ui/PageMenu';
import { PageScroll } from '../../src/ui/PageScroll';
import { PcFrame } from '../../src/ui/PcFrame';
import { SCROLL_BAR } from '../../src/ui/scrollBar';

let mockWidth = 1440;
jest.mock('expo-router', () => ({
  router: { navigate: jest.fn() },
  useRootNavigationState: () => ({
    index: 1,
    routes: [
      { key: 't', name: '(tabs)' },
      { key: 'p', name: 'goals' },
    ],
  }),
}));
jest.mock('../../src/ui/webAppInsets', () => ({ useWebAppInsets: () => ({ top: 0, bottom: 0 }) }));
jest.mock('../../src/ui/WallpaperScene', () => ({ WallpaperScene: ({ children }: { children: React.ReactNode }) => children }));
jest.mock('../../src/ui/GlassTabBar', () => ({
  SIDEBAR_MIN_WIDTH: 861,
  Sidebar: () => null,
  ShowSidebar: () => null,
  PhoneBar: () => null,
}));
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockWidth, height: 800, scale: 1, fontScale: 1 }),
}));
beforeAll(() => {
  Platform.OS = 'web';
});
afterAll(() => {
  Platform.OS = 'ios';
});

const show = (page: React.ReactNode) =>
  render(
    <SafeAreaProvider
      initialMetrics={{ frame: { x: 0, y: 0, width: mockWidth, height: 800 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}
    >
      <PcFrame screen="goals" routeKey="p" navigation={{ canGoBack: () => true, goBack: jest.fn() }}>
        {page}
      </PcFrame>
    </SafeAreaProvider>,
  );
const css = (el: { props: { style?: unknown } }) => StyleSheet.flatten(el.props.style as never) as unknown as Record<string, unknown>;

test('PC: the page scrolls at the window’s edge and leaves the strip for the ⋮ button inside', async () => {
  mockWidth = 1440;
  await show(<PageScroll testID="scroll">{null}</PageScroll>);
  expect(css(screen.getByTestId('page')).paddingRight).toBe(0);
  const s = css(screen.getByTestId('scroll'));
  expect(s.scrollbarGutter).toBe('stable');
  expect(Number(s.paddingRight) + SCROLL_BAR).toBe(MENU_GUTTER);
});

test('PC: a page that does not scroll as a whole keeps the strip free itself', async () => {
  mockWidth = 1440;
  await show(<Text>editor</Text>);
  expect(css(screen.getByTestId('page')).paddingRight).toBe(MENU_GUTTER);
});

test('the phone keeps its full width', async () => {
  mockWidth = 390;
  await show(<PageScroll testID="scroll">{null}</PageScroll>);
  expect(css(screen.getByTestId('page')).paddingRight).toBe(0);
  const s = css(screen.getByTestId('scroll'));
  expect(s.paddingRight).toBeUndefined();
  expect(s.scrollbarGutter).toBeUndefined();
});

test('the ⋮ button stands beside the scroll bar, not on it', () => {
  expect(MENU_RIGHT).toBeGreaterThanOrEqual(SCROLL_BAR + 1);
  expect(MENU_RIGHT + MENU_BUTTON + 4).toBeLessThanOrEqual(MENU_GUTTER);
});
