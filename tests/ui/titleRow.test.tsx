import { Text } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { PillSlot, TitleRow } from '../../src/ui/TitleRow';

test('with a pill to place, the title row shows it before the title and claims it', async () => {
  const claim = jest.fn();
  await render(
    <PillSlot.Provider value={{ pill: <Text>‹ Home</Text>, claim }}>
      <TitleRow>
        <Text>Tasks</Text>
      </TitleRow>
    </PillSlot.Provider>,
  );
  expect(screen.getByText('‹ Home')).toBeTruthy();
  expect(screen.getByText('Tasks')).toBeTruthy();
  expect(claim).toHaveBeenCalled();
});

test('without one, the title row is just the title', async () => {
  await render(
    <TitleRow>
      <Text>Tasks</Text>
    </TitleRow>,
  );
  expect(screen.getByText('Tasks')).toBeTruthy();
  expect(screen.queryByText('‹ Home')).toBeNull();
});
