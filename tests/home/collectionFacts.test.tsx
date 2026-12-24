// The line under each collection's picture.
import { screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { createDayService } from '../../src/days/days';
import { useCollectionFacts } from '../../src/home/collectionFacts';
import { withRecords } from '../tasks/fixtures';

beforeEach(() => jest.useFakeTimers({ advanceTimers: true, now: new Date(2026, 11, 17, 8, 0) }));
afterEach(() => jest.useRealTimers());

const Facts = () => {
  const f = useCollectionFacts();
  return <Text>{[f.health, f.money].join(' | ')}</Text>;
};

test('Health says today’s weight, Money what is saved this month', async () => {
  await withRecords(
    async (r, store) => {
      await createDayService(store).update('2026-12-17', () => ({ weight: 81.5 }));
      for (const [month, amount] of [
        ['2026-12', 1200],
        ['2026-11', 9000],
      ] as const)
        await r.create('money/transactions', 'money', month, {
          kind: 'transactions',
          month,
          items: [{ id: month, date: `${month}-02`, amount, payee: 'X', category: 'Jídlo' }],
        });
    },
    <Facts />,
  );
  expect(screen.getByText(/^81,5 kg today \| \+1\s200\sKč$/)).toBeTruthy();
});

test('with nothing entered they say so', async () => {
  await withRecords(async () => undefined, <Facts />);
  expect(screen.getByText('No weight today | Empty')).toBeTruthy();
});
