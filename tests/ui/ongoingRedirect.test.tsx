import { render } from '@testing-library/react-native';
import OngoingRoute from '../../app/ongoing';

const mockRedirect = jest.fn();
jest.mock('expo-router', () => ({
  Redirect: ({ href }: { href: string }) => {
    mockRedirect(href);
    return null;
  },
}));

test('the old /ongoing address opens Tasks (the Ongoing page is gone, owner 2026-12-17)', async () => {
  await render(<OngoingRoute />);
  expect(mockRedirect).toHaveBeenCalledWith('/tasks');
});
