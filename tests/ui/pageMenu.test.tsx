// The page menu (⋮, top right): for now one option, "Stretch to full width", ticked when on.
import { fireEvent, render, screen } from '@testing-library/react-native';
import { PageMenu } from '../../src/ui/PageMenu';
import { deviceStorage } from '../../src/ui/deviceStorage';
import { setStretched } from '../../src/ui/pageWidth';

const stretchItem = () => screen.getByRole('menuitem', { name: 'Stretch to full width' });

beforeEach(() => setStretched(false));

test('Stretch to full width turns on, closes the menu, is remembered, and shows a tick next time', async () => {
  await render(<PageMenu />);
  expect(screen.queryByRole('menu')).toBeNull();
  await fireEvent.press(screen.getByLabelText('Page options'));
  expect(stretchItem().props.accessibilityState).toMatchObject({ checked: false });
  await fireEvent.press(stretchItem());
  expect(deviceStorage.get('kompas.stretch')).toBe('1');
  expect(screen.queryByRole('menu')).toBeNull();
  await fireEvent.press(screen.getByLabelText('Page options'));
  expect(stretchItem().props.accessibilityState).toMatchObject({ checked: true });
});

test('picking it again turns it off', async () => {
  setStretched(true);
  await render(<PageMenu />);
  await fireEvent.press(screen.getByLabelText('Page options'));
  await fireEvent.press(stretchItem());
  expect(deviceStorage.get('kompas.stretch')).toBeNull();
});

test('a click outside closes the menu without changing anything', async () => {
  await render(<PageMenu />);
  await fireEvent.press(screen.getByLabelText('Page options'));
  await fireEvent.press(screen.getByLabelText('Close page options'));
  expect(screen.queryByRole('menu')).toBeNull();
  expect(deviceStorage.get('kompas.stretch')).toBeNull();
});
