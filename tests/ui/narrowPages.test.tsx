// A small phone, or large text (150 % on a 390 phone is a window of 260): seven days fit the card.
import { screen, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { HabitsScreen } from '../../src/habits/HabitsScreen';
import { withRecords } from '../tasks/fixtures';

let mockWidth = 260;
jest.mock('../../src/ui/useWindowSize', () => ({
  ...jest.requireActual('../../src/ui/useWindowSize'),
  useWindowSize: () => ({ width: mockWidth, height: 800, scale: 1, fontScale: 1 }),
}));

test.each([
  [260, false],
  [390, true],
])('the week at %i: seven days a row, the count of days beside the arrows only when it fits', async (width, beside) => {
  mockWidth = width;
  await withRecords(async () => undefined, <HabitsScreen onOpenDay={() => undefined} />);
  const week = within(await screen.findByTestId('habits-week'));
  expect(week.getAllByRole('checkbox').length % 7).toBe(0);
  const text = within(screen.getByTestId('habits-half')).getByText(/with an entry$/);
  // Under the title it has a space below it; beside the arrows it has none.
  expect(StyleSheet.flatten(text.props.style).marginBottom === undefined).toBe(beside);
});
