// Long names stay on the screen (22 Dec check with long data on a phone).
import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { Tag } from '../../src/god/godUi';
import { Chip } from '../../src/ui/controls';

const LONG = 'A category with a name much longer than the screen of a phone';

test('a chip is never wider than its row: its label wraps', async () => {
  await render(<Chip label={LONG} />);
  expect(StyleSheet.flatten(screen.getByRole('button').props.style).maxWidth).toBe('100%');
});

test("a row's label takes at most half of it, so the title beside it shows", async () => {
  await render(<Tag text={LONG} />);
  expect(StyleSheet.flatten(screen.getByText(LONG).props.style).maxWidth).toBe('50%');
});
