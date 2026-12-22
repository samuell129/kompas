import type { ComponentProps } from 'react';
import { StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { GlassTabBar, SIDEBAR_WIDTH } from '../../src/ui/GlassTabBar';

jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual('react-native-safe-area-context'),
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
const mockNavigate = jest.fn();
jest.mock('expo-router', () => ({ router: { navigate: (h: string) => mockNavigate(h) } }));

const ROUTES: [string, string][] = [
  ['index', 'Home'],
  ['inbox', 'Inbox'],
  ['calendar', 'Calendar'],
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

const tabs = () => screen.getAllByRole('link').map((t) => t.props.accessibilityLabel);

test('narrow bar shows exactly Home, Personal, Work, Collections, Calendar (owner, 2026-12-17)', async () => {
  await render(<GlassTabBar {...props()} wide={false} />);
  expect(tabs()).toEqual(['Home', 'Personal', 'Work', 'Collections', 'Calendar']);
  await fireEvent.press(screen.getByRole('link', { name: 'Work' }));
  expect(mockNavigate).toHaveBeenLastCalledWith('/work');
});

test('wide sidebar shows all ten in order; Tasks, Projects and Goals open their pages', async () => {
  await render(<GlassTabBar {...props()} wide />);
  expect(tabs()).toEqual(['Home', 'Inbox', 'Calendar', 'Tasks', 'Projects', 'Goals', 'Areas', 'Collections', 'Notes', 'Settings']);
  await fireEvent.press(screen.getByRole('link', { name: 'Projects' }));
  expect(mockNavigate).toHaveBeenLastCalledWith('/projects');
  await fireEvent.press(screen.getByRole('link', { name: 'Goals' }));
  expect(mockNavigate).toHaveBeenLastCalledWith('/goals');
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

test('the PC strip is 92 px wide: every label under its icon on one line, Settings at the bottom', async () => {
  await render(<GlassTabBar {...props()} wide />);
  const css = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style);
  expect(css('sidebar')).toMatchObject({ width: SIDEBAR_WIDTH, padding: 14, paddingRight: 14 });
  expect(SIDEBAR_WIDTH - 2 * 14).toBe(92);
  const styleOf = (name: string) => {
    const s = screen.getByRole('link', { name }).props.style;
    return StyleSheet.flatten(typeof s === 'function' ? s({}) : s);
  };
  expect(styleOf('Home').flexDirection ?? 'column').toBe('column');
  expect(styleOf('Settings').marginTop).toBe('auto');
  expect(styleOf('Notes').marginTop).toBeUndefined();
  expect(screen.getByText('Collections').props.numberOfLines).toBe(1);
});
