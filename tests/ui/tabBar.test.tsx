import type { ComponentProps } from 'react';
import { StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { GlassTabBar } from '../../src/ui/GlassTabBar';

jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual('react-native-safe-area-context'),
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const ROUTES: [string, string][] = [
  ['index', 'Home'],
  ['inbox', 'Inbox'],
  ['calendar', 'Calendar'],
  ['ongoing', 'Ongoing'],
  ['areas', 'Areas'],
  ['collections', 'Collections'],
  ['notes', 'Notes'],
  ['settings', 'Settings'],
];

type BarProps = Omit<ComponentProps<typeof GlassTabBar>, 'wide'>;

function props(): BarProps {
  const routes = ROUTES.map(([name]) => ({ key: `${name}-k`, name }));
  const descriptors = Object.fromEntries(ROUTES.map(([name, title]) => [`${name}-k`, { options: { title } }]));
  return {
    state: { index: 0, routes },
    descriptors,
    emitter: { emit: () => ({ defaultPrevented: false }) },
    navigateToTab: () => undefined,
  } as unknown as BarProps;
}

const tabs = () => screen.getAllByRole('tab').map((t) => t.props.accessibilityLabel);

test('narrow bar shows exactly Home, Ongoing, Areas, Collections, Calendar', async () => {
  await render(<GlassTabBar {...props()} wide={false} />);
  expect(tabs()).toEqual(['Home', 'Ongoing', 'Areas', 'Collections', 'Calendar']);
});

test('wide sidebar shows all eight in order', async () => {
  await render(<GlassTabBar {...props()} wide />);
  expect(tabs()).toEqual(['Home', 'Inbox', 'Calendar', 'Ongoing', 'Areas', 'Collections', 'Notes', 'Settings']);
});

test('narrow bar floats in front of the page, which scrolls on behind it (owner, 2026-12-15)', async () => {
  await render(<GlassTabBar {...props()} wide={false} />);
  expect(StyleSheet.flatten(screen.getByTestId('phone-tab-bar').props.style)).toMatchObject({
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  });
});
