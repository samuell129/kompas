// High priority has one sign everywhere: an orange "!" before the title (owner, 23 Dec 2026). Red means overdue.
import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { HighSign, tickColor } from '../../src/tasks/HighSign';
import { readable } from '../../src/ui/readable';
import { buildTheme } from '../../src/ui/theme';

test('an orange "!" that a screen reader calls "High priority"; none for the others or once done', async () => {
  const { rerender } = await render(<HighSign task={{ priority: 'high', status: 'open' }} />);
  const sign = screen.getByLabelText('High priority');
  expect(sign).toHaveTextContent('!');
  expect(sign.props.children).toBe('!\u00a0'); // never alone on a line before a very long word
  expect(StyleSheet.flatten(sign.props.style).color).toBe(readable('#FF9500', false));
  await rerender(<HighSign task={{ priority: 'high', status: 'done' }} />);
  expect(screen.queryByLabelText('High priority')).toBeNull();
  await rerender(<HighSign task={{ priority: 'normal', status: 'open' }} />);
  expect(screen.queryByLabelText('High priority')).toBeNull();
});

test('the tick circle is red only when the task is overdue', () => {
  const t = buildTheme({ scheme: 'light' });
  expect(tickColor(true, t)).toBe(t.danger);
  expect(tickColor(false, t)).toBe(t.fill);
});
