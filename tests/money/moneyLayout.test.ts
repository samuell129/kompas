import { DEFAULT_MONEY_LAYOUT, readMoneyLayout } from '../../src/money/moneyLayout';

test('a saved layout: unknown cards dropped, new ones added at the end', () => {
  const l = readMoneyLayout({ order: ['notes', 'weather', 'notes'], hidden: ['crypto', 3] });
  expect(l.order[0]).toBe('notes');
  expect(l.order).toHaveLength(DEFAULT_MONEY_LAYOUT.order.length);
  expect(l.hidden).toEqual(['crypto']);
  expect(readMoneyLayout('nonsense')).toEqual(DEFAULT_MONEY_LAYOUT);
});
