// Phase 3, 2A: a magnifier first in Home's round buttons opens search.
import { fireEvent, render, screen } from '@testing-library/react-native';
import { HomeHeader } from '../../src/home/HomeHeader';
import { onShortcut } from '../../src/ui/shortcuts';

test.each([false, true])('the Search button comes first and opens search (wide: %s)', async (wide) => {
  const opened = jest.fn();
  const stop = onShortcut('search', opened);
  await render(<HomeHeader now={new Date(2026, 11, 18, 9, 0)} name="" inboxCount={0} wide={wide} onOpen={jest.fn()} />);
  const buttons = screen.getAllByRole('button');
  expect(buttons[0].props.accessibilityLabel).toBe('Search');
  await fireEvent.press(screen.getByRole('button', { name: 'Search' }));
  expect(opened).toHaveBeenCalled();
  stop();
});
