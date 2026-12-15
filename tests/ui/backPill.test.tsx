import { fireEvent, render, screen } from '@testing-library/react-native';
import { BackPill } from '../../src/ui/BackPill';

test('the pill shows where it goes and goes there when pressed', async () => {
  const onPress = jest.fn();
  await render(<BackPill label="Tasks" onPress={onPress} />);
  expect(screen.getByText('Tasks')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Back to Tasks' }));
  expect(onPress).toHaveBeenCalled();
});
