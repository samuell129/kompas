// Keyboard shortcuts (page menu, or the ? key) opens a small sheet listing them.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { ShortcutsSheet } from '../../src/ui/ShortcutsSheet';
import { emitShortcut, SHORTCUT_LIST } from '../../src/ui/shortcuts';

test('opens on the shortcut, lists every shortcut, and Done closes it', async () => {
  await render(<ShortcutsSheet />);
  expect(screen.queryByText('Keyboard shortcuts')).toBeNull();
  await act(() => void emitShortcut('shortcuts'));
  expect(screen.getByText('Keyboard shortcuts')).toBeTruthy();
  for (const s of SHORTCUT_LIST) expect(screen.getByText(s.does)).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
  expect(screen.queryByText('Keyboard shortcuts')).toBeNull();
});
