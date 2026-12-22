// The right-click menu's submenus never cover the menu (owner, 22 Dec: Color lay over it) and stay in the window.
import { StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { FormatMenu } from '../../src/notes/FormatMenu';

const mockWindow = { width: 1400, height: 814, scale: 1, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => mockWindow }));

const item = (name: string) => screen.getByRole('menuitem', { name });
type Box = { left: number; top: number; width: number };
const box = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style) as Box;
const HEIGHT = { Format: 260, Color: 390, Paragraph: 300, Insert: 182 };

async function show(width: number, height: number, x: number, y: number) {
  Object.assign(mockWindow, { width, height });
  return render(<FormatMenu at={{ x, y }} lineStyle="body" onPick={jest.fn()} onClose={jest.fn()} />);
}

test.each([600, 690, 800, 1000, 1400])('in a %i px window every submenu sits beside the menu, inside the window', async (width) => {
  for (let x = 0; x <= width; x += 45) {
    const view = await show(width, 814, x, 780);
    for (const name of ['Format', 'Color', 'Paragraph', 'Insert'] as const) {
      await fireEvent.press(item(name));
      const menu = box('format-menu');
      const sub = box('format-submenu');
      // The two may touch by the 6 px the submenu is tucked under the menu's edge.
      expect(Math.min(menu.left + menu.width, sub.left + sub.width) - Math.max(menu.left, sub.left)).toBeLessThanOrEqual(6);
      expect(sub.left).toBeGreaterThanOrEqual(0);
      expect(sub.left + sub.width).toBeLessThanOrEqual(width);
      expect(sub.top + HEIGHT[name]).toBeLessThanOrEqual(814);
    }
    await view.unmount();
  }
});

test('in a window too narrow for two menus the submenu takes the menu’s place, with a way back', async () => {
  await show(375, 812, 120, 200);
  await fireEvent.press(item('Color'));
  expect(screen.queryByTestId('format-menu')).toBeNull();
  const sub = box('format-submenu');
  expect(sub.left).toBeGreaterThanOrEqual(0);
  expect(sub.left + sub.width).toBeLessThanOrEqual(375);
  await fireEvent.press(item('Back'));
  expect(item('Cut')).toBeTruthy();
  expect(screen.queryByTestId('format-submenu')).toBeNull();
});
