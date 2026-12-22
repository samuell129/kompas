import { Text } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { LongList } from '../../src/ui/LongList';

const items = Array.from({ length: 120 }, (_, i) => `Row ${i + 1}`);
const row = (x: string) => <Text key={x}>{x}</Text>;

test('draws 50 rows, then 50 more on each press, and no button at the end', async () => {
  await render(<LongList items={items} row={row} what="Overdue" />);
  expect(screen.getAllByText(/^Row/)).toHaveLength(50);
  expect(screen.getByText('Show 50 more (70 left)')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Show more of Overdue'));
  expect(screen.getByText('Show 20 more (20 left)')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Show more of Overdue'));
  expect(screen.getAllByText(/^Row/)).toHaveLength(120);
  expect(screen.queryByLabelText('Show more of Overdue')).toBeNull();
});

test('a short list has no button', async () => {
  await render(<LongList items={items.slice(0, 50)} row={row} what="Overdue" />);
  expect(screen.queryByLabelText('Show more of Overdue')).toBeNull();
});
