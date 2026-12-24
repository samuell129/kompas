// The top bar as in iOS 26 (owner's recording, 22 Dec): no bar at rest; the page slides under a clear,
// blurred top, the page's name fades in at the centre, and the back button stays where it is.
import { Platform, StyleSheet, Text } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { PageHeader } from '../../src/ui/PageHeader';
import { PageScroll } from '../../src/ui/PageScroll';
import { PcFrame } from '../../src/ui/PcFrame';

let mockState: object;
const mockNavigate = jest.fn();
jest.mock('expo-router', () => ({ router: { navigate: (h: string) => mockNavigate(h) }, useRootNavigationState: () => mockState }));
jest.mock('../../src/ui/webAppInsets', () => ({ useWebAppInsets: () => ({ top: 0, bottom: 0 }) }));
jest.mock('../../src/ui/WallpaperScene', () => ({ WallpaperScene: ({ children }: { children: React.ReactNode }) => children }));
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 390, height: 800, scale: 1, fontScale: 1 }),
}));
beforeAll(() => {
  Platform.OS = 'web';
});
afterAll(() => {
  Platform.OS = 'ios';
});

const show = (name: string, page: React.ReactNode) => {
  mockState = {
    index: 1,
    routes: [
      { key: 't', name: '(tabs)' },
      { key: 'p', name },
    ],
  };
  return render(
    <SafeAreaProvider
      initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 800 }, insets: { top: 47, left: 0, right: 0, bottom: 0 } }}
    >
      <PcFrame screen={name} routeKey="p" navigation={{ canGoBack: () => true, goBack: jest.fn() }}>
        {page}
      </PcFrame>
    </SafeAreaProvider>,
  );
};
const scrollTo = (y: number) => fireEvent.scroll(screen.getByTestId('scroll'), { nativeEvent: { contentOffset: { x: 0, y } } });
const css = (id: string) => StyleSheet.flatten(screen.getByTestId(id, { includeHiddenElements: true }).props.style);
const list = (
  <PageScroll testID="scroll" contentContainerStyle={{ padding: 16 }}>
    <PageHeader title="Bible verses" />
  </PageScroll>
);

test('at rest there is no bar: only the back button, over the page', async () => {
  await show('bible', list);
  expect(css('bar-fade').opacity).toBe(0);
  expect(css('bar-title').opacity).toBe(0);
  expect(screen.getAllByRole('button', { name: /^Back to/ })).toHaveLength(1);
  // The page starts under the status bar and the button, and can slide beneath both.
  const pad = StyleSheet.flatten(screen.getByTestId('scroll').props.contentContainerStyle).paddingTop;
  expect(pad).toBeGreaterThanOrEqual(47 + 44);
});

test('the page slides under a blurred top, then its name shows; back at the top both go', async () => {
  await show('bible', list);
  await scrollTo(12);
  expect(css('bar-fade').opacity).toBe(1);
  expect(css('bar-title').opacity).toBe(0); // the large title is still in sight
  await scrollTo(80);
  expect(css('bar-title').opacity).toBe(1);
  expect(screen.getByTestId('bar-title', { includeHiddenElements: true })).toHaveTextContent('Bible verses');
  await fireEvent.press(screen.getByRole('button', { name: /^Back to/ }));
  expect(mockNavigate).toHaveBeenCalledTimes(1); // opened fresh: back goes to its section
  await scrollTo(0);
  expect(css('bar-fade').opacity).toBe(0);
  expect(css('bar-title').opacity).toBe(0);
});

test('a detail page shows its own name; one without a name, its kind', async () => {
  const view = await show(
    'task/[id]',
    <PageScroll testID="scroll" title="Buy varnish">
      {null}
    </PageScroll>,
  );
  expect(screen.getByTestId('bar-title', { includeHiddenElements: true })).toHaveTextContent('Buy varnish');
  await view.unmount();
  await show(
    'task/[id]',
    <PageScroll testID="scroll" title="">
      {null}
    </PageScroll>,
  );
  expect(screen.getByTestId('bar-title', { includeHiddenElements: true })).toHaveTextContent('Task');
});

test("a page without a title of its own gets the frame's, inside what scrolls", async () => {
  await show('conflicts', <PageScroll testID="scroll">{null}</PageScroll>);
  expect(screen.getByRole('header', { name: 'Conflicts' })).toBeTruthy();
});

test('a page that does not scroll as a whole keeps the button on its own row', async () => {
  await show('note/[localId]', <Text>editor</Text>);
  expect(screen.queryByTestId('bar-fade', { includeHiddenElements: true })).toBeNull();
  expect(screen.getAllByRole('button', { name: /^Back to/ })).toHaveLength(1);
});
