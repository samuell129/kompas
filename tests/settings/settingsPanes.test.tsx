import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text, useWindowDimensions } from 'react-native';
import { SettingsPanes, type Pane } from '../../src/settings/SettingsPanes';
import { SettingsIcon } from '../../src/settings/settingsIcons';
import { deviceStorage } from '../../src/ui/deviceStorage';

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: jest.fn() }));
const size = (width: number) => (useWindowDimensions as jest.Mock).mockReturnValue({ width, height: 900, scale: 1, fontScale: 1 });

const panes: Pane[] = [
  { id: 'name', label: 'Your name', icon: 'general', color: '#8E8E93', sub: 'Sam', group: 'You', render: () => <Text>Name pane</Text> },
  {
    id: 'habits',
    label: 'Habits',
    icon: 'habits',
    color: '#34C759',
    sub: '7 active',
    group: 'Every day',
    render: () => <Text>Habits pane</Text>,
  },
];

beforeEach(() => deviceStorage.set('settings.pane', null));

test('wide: the list beside the first pane; a row shows its pane and is remembered', async () => {
  size(1400);
  await render(<SettingsPanes panes={panes} />);
  expect(screen.getByText('Name pane')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Your name, Sam' }).props.accessibilityState.selected).toBe(true);
  await fireEvent.press(screen.getByRole('button', { name: 'Habits, 7 active' }));
  expect(screen.getByText('Habits pane')).toBeTruthy();
  expect(screen.queryByText('Name pane')).toBeNull();
  expect(deviceStorage.get('settings.pane')).toBe('habits');
});

test('phone: the grouped list first; a row opens its pane, "‹ All settings" goes back', async () => {
  size(375);
  await render(<SettingsPanes panes={panes} />);
  expect(screen.getByText('EVERY DAY')).toBeTruthy();
  expect(screen.queryByText('Habits pane')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Habits, 7 active' }));
  expect(screen.getByText('Habits pane')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Back to Settings' }));
  expect(screen.getByRole('button', { name: 'Your name, Sam' })).toBeTruthy();
});

test('phone opens on the list even when a pane was remembered', async () => {
  deviceStorage.set('settings.pane', 'habits');
  size(375);
  await render(<SettingsPanes panes={panes} />);
  expect(screen.queryByText('Habits pane')).toBeNull();
  expect(screen.getByRole('button', { name: 'Habits, 7 active' })).toBeTruthy();
});

test('every category glyph draws, plain and selected', async () => {
  const names = ['general', 'habits', 'journal', 'vitamins', 'calendar', 'account', 'shortcuts', 'about'] as const;
  for (const name of names) {
    await render(<SettingsIcon name={name} color="#248A3D" />);
    await render(<SettingsIcon name={name} color="#248A3D" selected />);
  }
});
