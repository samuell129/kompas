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

// Finding 9 of the 22 Dec review: a phone has no hover, so the names are always there.
test('on the phone every round button has its name under it; on the PC the names stay in the tooltip', async () => {
  const names = ['Search', 'Inbox', 'Daily note', 'Notes', 'Settings', 'Edit'];
  const at = new Date(2026, 11, 18, 9, 0);
  const phone = await render(<HomeHeader now={at} name="" inboxCount={120} wide={false} onOpen={jest.fn()} onEdit={jest.fn()} />);
  for (const n of names) expect(screen.getByText(n, { includeHiddenElements: true })).toBeTruthy(); // the button already says it
  expect(screen.getByRole('button', { name: 'Inbox, 120' })).toBeTruthy();
  await phone.unmount();
  await render(<HomeHeader now={at} name="" inboxCount={120} wide onOpen={jest.fn()} onEdit={jest.fn()} />);
  for (const n of names) expect(screen.queryByText(n, { includeHiddenElements: true })).toBeNull();
});
