// Phase 3, 2A: Home opens search: a round button on the PC, a field under the title on the phone.
import { fireEvent, render, screen } from '@testing-library/react-native';
import { HomeHeader } from '../../src/home/HomeHeader';
import { onShortcut } from '../../src/ui/shortcuts';

test.each([false, true])('Search opens search (wide: %s)', async (wide) => {
  const opened = jest.fn();
  const stop = onShortcut('search', opened);
  await render(<HomeHeader now={new Date(2026, 11, 18, 9, 0)} name="" inboxCount={0} wide={wide} onOpen={jest.fn()} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Search' }));
  expect(opened).toHaveBeenCalled();
  stop();
});

test('on the phone the Inbox button carries its count; Edit Home gives way to Done', async () => {
  const at = new Date(2026, 11, 18, 9, 0);
  const view = await render(<HomeHeader now={at} name="" inboxCount={120} wide={false} onOpen={jest.fn()} />);
  expect(screen.getByRole('button', { name: 'Inbox, 120' })).toBeTruthy();
  expect(screen.getByText('99+', { includeHiddenElements: true })).toBeTruthy();
  const onEdit = jest.fn();
  await view.rerender(<HomeHeader now={at} name="" inboxCount={120} wide={false} onOpen={jest.fn()} editing onEdit={onEdit} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
  expect(onEdit).toHaveBeenCalledWith(false);
});
