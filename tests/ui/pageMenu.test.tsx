// The page menu (⋮, top right), layout C (owner's pick 17 Dec, docs/mockups/page-menu.png): the page's own
// actions on top under the page's name, then the groups every page shares.
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';
import { PageMenu } from '../../src/ui/PageMenu';
import { PageActionsScope, usePageActions, type PageAction } from '../../src/ui/pageActions';
import { deviceStorage } from '../../src/ui/deviceStorage';
import { setStretched } from '../../src/ui/pageWidth';
import { onShortcut } from '../../src/ui/shortcuts';

const openMenu = () => fireEvent.press(screen.getByLabelText('Page options'));
const item = (name: string) => screen.getByRole('menuitem', { name });
const stretchItem = () => item('Stretch to full width');

beforeEach(() => setStretched(false));

test('Stretch to full width turns on, closes the menu, is remembered, and shows a tick next time', async () => {
  await render(<PageMenu />);
  expect(screen.queryByRole('menu')).toBeNull();
  await openMenu();
  expect(stretchItem().props.accessibilityState).toMatchObject({ checked: false });
  await fireEvent.press(stretchItem());
  expect(deviceStorage.get('kompas.stretch')).toBe('1');
  expect(screen.queryByRole('menu')).toBeNull();
  await openMenu();
  expect(stretchItem().props.accessibilityState).toMatchObject({ checked: true });
});

test('picking it again turns it off', async () => {
  setStretched(true);
  await render(<PageMenu />);
  await openMenu();
  await fireEvent.press(stretchItem());
  expect(deviceStorage.get('kompas.stretch')).toBeNull();
});

test('a click outside closes the menu without changing anything', async () => {
  await render(<PageMenu />);
  await openMenu();
  await fireEvent.press(screen.getByLabelText('Close page options'));
  expect(screen.queryByRole('menu')).toBeNull();
  expect(deviceStorage.get('kompas.stretch')).toBeNull();
});

test('every page has Keyboard shortcuts and Settings; with no actions of its own there is no page group', async () => {
  const sheet = jest.fn();
  const off = onShortcut('shortcuts', sheet);
  await render(<PageMenu />);
  await openMenu();
  expect(screen.queryByTestId('page-group')).toBeNull();
  await fireEvent.press(item('Keyboard shortcuts'));
  expect(sheet).toHaveBeenCalled();
  expect(screen.queryByRole('menu')).toBeNull();
  await openMenu();
  await fireEvent.press(item('Settings'));
  expect(router.push).toHaveBeenCalledWith('/settings');
  off();
});

// A page that offers its own actions, as Books does.
function Page({ onNew }: { onNew: () => void }) {
  const [show, setShow] = useState('all');
  const actions: PageAction[] = [
    {
      label: 'Show',
      icon: ['filter_list', 'line.3.horizontal.decrease'],
      options: [
        { value: 'all', label: 'All' },
        { value: 'read', label: 'Read' },
      ],
      value: show,
      onChoose: setShow,
    },
    { label: 'New book…', icon: ['add', 'plus'], onPress: onNew },
  ];
  usePageActions('Books', actions);
  return <Text>showing {show}</Text>;
}

test("the page's own actions come first, under its name, and act on the page", async () => {
  const onNew = jest.fn();
  await render(
    <>
      <Page onNew={onNew} />
      <PageMenu />
    </>,
  );
  await openMenu();
  expect(screen.getByTestId('page-group')).toBeTruthy();
  expect(screen.getByText('Books')).toBeTruthy();
  // A choice shows its current value; opening it lists the choices, the current one ticked.
  expect(screen.getByText('All')).toBeTruthy();
  await fireEvent.press(item('Show'));
  expect(item('Read').props.accessibilityState).toMatchObject({ checked: false });
  await fireEvent.press(item('Read'));
  expect(screen.getByText('showing read')).toBeTruthy();
  expect(screen.queryByRole('menu')).toBeNull();
  await openMenu();
  await fireEvent.press(item('New book…'));
  expect(onNew).toHaveBeenCalled();
});

// Home stays loaded under a page opened from it: its "Edit Home" stood in the Journal's menu (owner, 24 Dec 2026).
test('a page open over another does not show the actions of the one under it', async () => {
  await render(
    <>
      <PageActionsScope>
        <Page onNew={() => undefined} />
      </PageActionsScope>
      <PageActionsScope>
        <PageMenu />
      </PageActionsScope>
    </>,
  );
  await openMenu();
  expect(screen.queryByTestId('page-group')).toBeNull();
  expect(screen.queryByText('Books')).toBeNull();
});

test('leaving the page takes its actions out of the menu', async () => {
  const view = await render(
    <>
      <Page onNew={() => undefined} />
      <PageMenu />
    </>,
  );
  await view.rerender(<PageMenu />);
  await openMenu();
  expect(screen.queryByTestId('page-group')).toBeNull();
});
