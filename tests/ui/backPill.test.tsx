// The back button is a round glass button with only the chevron (owner's pick B, 20 Dec,
// docs/mockups/back-apple.png); where it goes is in its screen-reader label.
import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { BackPill } from '../../src/ui/BackPill';

test('a 44 pt round button, chevron only, that says where it goes and goes there', async () => {
  const onPress = jest.fn();
  await render(<BackPill label="Tasks" onPress={onPress} />);
  expect(screen.queryByText('Tasks')).toBeNull();
  const glass = StyleSheet.flatten(screen.getByTestId('back-circle').props.style);
  expect(glass).toMatchObject({ width: 44, height: 44, borderRadius: 22 });
  await fireEvent.press(screen.getByRole('button', { name: 'Back to Tasks' }));
  expect(onPress).toHaveBeenCalled();
});
