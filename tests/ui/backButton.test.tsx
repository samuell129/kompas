import { Text } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { TabScreen } from '../../src/ui/TabScreen';

const mockNavigate = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ navigate: mockNavigate }) }));
let mockWidth = 750;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockWidth, height: 800, scale: 1, fontScale: 1 }),
}));

const page = (back: boolean) => (
  <TabScreen title="Inbox" back={back}>
    <Text>content</Text>
  </TabScreen>
);

test('on the phone a back screen has "‹ Home" that goes to Home', async () => {
  await render(page(true));
  await fireEvent.press(screen.getByRole('button', { name: 'Back to Home' }));
  expect(mockNavigate).toHaveBeenCalledWith('/');
});

test('without back, or on a wide window, there is no Home button', async () => {
  await render(page(false));
  expect(screen.queryByRole('button', { name: 'Back to Home' })).toBeNull();
  mockWidth = 1200;
  await render(page(true));
  expect(screen.queryByRole('button', { name: 'Back to Home' })).toBeNull();
});

test('on a wide window the page keeps a gutter on the right for the ⋮ menu', async () => {
  mockWidth = 1200;
  await render(page(false));
  // The whole page (its scroll bar included) stops before the menu's strip (owner, 21 Dec).
  let n = screen.getByRole('header').parent;
  const pads: unknown[] = [];
  while (n) {
    const st = [n.props.style].flat(Infinity).filter(Boolean) as { paddingRight?: number }[];
    for (const x of st) if (x.paddingRight !== undefined) pads.push(x.paddingRight);
    n = n.parent;
  }
  expect(pads).toContain(52);
});
