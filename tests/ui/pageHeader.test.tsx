import { Text } from 'react-native';
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { PageHeader, facts } from '../../src/ui/PageHeader';

let mockWidth = 1200;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockWidth, height: 800, scale: 1, fontScale: 1 }),
}));

test('the facts line leaves out the parts that are 0, and says so when all are', () => {
  expect(
    facts(
      [
        [5, 'open'],
        [0, 'overdue', true],
        [2, 'done this week'],
      ],
      'No open tasks',
    ).map((p) => p.text),
  ).toEqual(['5 open', '2 done this week']);
  expect(facts([[1, 'overdue', true]], '')[0]).toEqual({ text: '1 overdue', warn: true });
  expect(facts([[0, 'open']], 'No open tasks')).toEqual([{ text: 'No open tasks' }]);
  // A label pair: singular for 1, plural otherwise.
  expect(
    facts(
      [
        [1, ['goal', 'goals']],
        [3, ['goal', 'goals']],
      ],
      '',
    ).map((p) => p.text),
  ).toEqual(['1 goal', '3 goals']);
  // A label starting with "-" joins its number: "5-day streak".
  expect(facts([[5, '-day streak']], '')[0].text).toBe('5-day streak');
});

test('one header: title, facts, one blue main action, links and the second row', async () => {
  const onNew = jest.fn();
  const onHome = jest.fn();
  await render(
    <PageHeader
      title="Tasks"
      facts={facts(
        [
          [5, 'open'],
          [1, 'overdue', true],
        ],
        'No open tasks',
      )}
      action={{ label: 'New task', onPress: onNew }}
      links={[{ label: 'Home', onPress: onHome }]}
    >
      <Text>Board</Text>
    </PageHeader>,
  );
  expect(screen.getByRole('header', { name: 'Tasks' })).toBeTruthy();
  expect(screen.getByText('5 open · 1 overdue')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'New task' }));
  expect(onNew).toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: 'Home' }));
  expect(onHome).toHaveBeenCalled();
  expect(screen.getByText('Board')).toBeTruthy();
  expect(within(screen.getByTestId('page-top')).getByTestId('page-action')).toBeTruthy();
});

test('on the phone the main action spans the width under the title, where the thumb reaches', async () => {
  mockWidth = 390;
  await render(<PageHeader title="Books" action={{ label: 'New book', onPress: () => undefined }} />);
  expect(screen.getByTestId('page-action')).toBeTruthy();
  expect(within(screen.getByTestId('page-top')).queryByTestId('page-action')).toBeNull();
});
