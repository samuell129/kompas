// A folder can take any colour: the last swatch opens a field for a hex colour (owner, 21 Dec: "add custom color").
import { fireEvent, render, screen } from '@testing-library/react-native';
import { ColorRow } from '../../src/personal/FoldersCard';

test('the custom swatch takes a hex colour; a wrong one is not used', async () => {
  const pick = jest.fn();
  await render(<ColorRow value="#FFCC00" onChange={pick} />);
  await fireEvent.press(screen.getByRole('radio', { name: 'Custom colour' }));
  const field = screen.getByLabelText('Hex colour');
  await fireEvent.changeText(field, '12ab');
  expect(pick).not.toHaveBeenCalled();
  await fireEvent.changeText(field, '3a7bd5');
  expect(pick).toHaveBeenCalledWith('#3A7BD5');
});

test('a colour that is not one of the swatches shows in the custom swatch, chosen', async () => {
  await render(<ColorRow value="#3A7BD5" onChange={() => undefined} />);
  expect(screen.getByRole('radio', { name: 'Custom colour' }).props.accessibilityState).toEqual({ checked: true });
});
