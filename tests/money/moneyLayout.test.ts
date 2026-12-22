import { DEFAULT_MONEY_LAYOUT, moneySpans, readMoneyLayout, type MoneyCardId } from '../../src/money/moneyLayout';
import { moveCard, toggleHidden } from '../../src/ui/cardLayout';

const spans = (order: MoneyCardId[]) => moneySpans(order).map((x) => `${x.id} ${x.span}`);

test('the default is the owner’s draft: every row full', () => {
  expect(spans(DEFAULT_MONEY_LAYOUT.order)).toEqual([
    'wealth 4',
    'cashflow 8',
    'stocks 4',
    'crypto 4',
    'children 4',
    'budget 4',
    'spending 4',
    'planned 4',
    'transactions 8',
    'notes 4',
  ]);
});

test('a row that ends early is filled by its cards, so moving and hiding leave no hole', () => {
  expect(spans(['stocks', 'crypto', 'cashflow', 'notes'])).toEqual(['stocks 6', 'crypto 6', 'cashflow 8', 'notes 4']);
  expect(spans(['cashflow', 'transactions'])).toEqual(['cashflow 12', 'transactions 12']);
  expect(spans(['stocks'])).toEqual(['stocks 12']);
});

test('whatever is moved or hidden, every row adds up to 12', () => {
  let l = DEFAULT_MONEY_LAYOUT;
  const ids = DEFAULT_MONEY_LAYOUT.order;
  for (let i = 0; i < 200; i++) {
    const id = ids[(i * 7) % ids.length];
    l = i % 5 === 0 ? toggleHidden(l, id) : moveCard(l, id, i % 2 ? 1 : -1);
    let row = 0;
    for (const x of moneySpans(l.order.filter((c) => !l.hidden.includes(c)))) {
      row += x.span;
      expect(row).toBeLessThanOrEqual(12);
      if (row === 12) row = 0;
    }
    expect(row).toBe(0);
    expect([...l.order].sort()).toEqual([...ids].sort());
  }
});

test('a saved layout: unknown cards dropped, new ones added at the end', () => {
  const l = readMoneyLayout({ order: ['notes', 'weather', 'notes'], hidden: ['crypto', 3] });
  expect(l.order[0]).toBe('notes');
  expect(l.order).toHaveLength(DEFAULT_MONEY_LAYOUT.order.length);
  expect(l.hidden).toEqual(['crypto']);
  expect(readMoneyLayout('nonsense')).toEqual(DEFAULT_MONEY_LAYOUT);
});
