import { DEFAULT_MONEY_LAYOUT, moneyColumns, readMoneyLayout } from '../../src/money/moneyLayout';

test('tiles in a row: three, two in a narrower window, one on the phone', () => {
  expect([1920, 1060, 1059, 861, 860, 390].map(moneyColumns)).toEqual([3, 3, 2, 2, 1, 1]);
});

test('a saved layout: unknown cards dropped, new ones added at the end', () => {
  const l = readMoneyLayout({ order: ['notes', 'weather', 'notes'], hidden: ['crypto', 3] });
  expect(l.order[0]).toBe('notes');
  expect(l.order).toHaveLength(DEFAULT_MONEY_LAYOUT.order.length);
  expect(l.hidden).toEqual(['crypto']);
  expect(readMoneyLayout('nonsense')).toEqual(DEFAULT_MONEY_LAYOUT);
});
