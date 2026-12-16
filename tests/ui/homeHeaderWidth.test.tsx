// The greeting and the clock line up with the cards' edges on a wide window (owner, 2026-12-15).
import { StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { HomeHeader } from '../../src/home/HomeHeader';
import { PAGE_WIDTH } from '../../src/ui/pageWidth';

test('the header is as wide as the cards and centred above them', async () => {
  await render(<HomeHeader now={new Date(2026, 11, 15, 11, 3)} name="Sam" inboxCount={0} wide onOpen={jest.fn()} />);
  const style = StyleSheet.flatten(screen.getByTestId('home-header').props.style);
  expect(style).toMatchObject({ maxWidth: PAGE_WIDTH - 32, width: '100%', alignSelf: 'center' });
});
