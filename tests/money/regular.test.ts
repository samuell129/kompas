import { dueIn, payPlanned, regularMonthly, toPlanned } from '../../src/money/moneyModel';

const rent = { id: 'r1', item: 'Rent', date: '2027-01-31', amount: 14500, category: 'housing', paid: false, repeat: '1 month 31' };

test('paid makes the next one, on the same day of the month', () => {
  const { rows, next } = payPlanned([rent], 'r1', true);
  expect(next).toBe('2027-02-28');
  expect(rows[0]).toMatchObject({ id: 'r1', paid: true });
  expect(rows[1]).toMatchObject({
    item: 'Rent',
    date: '2027-02-28',
    amount: 14500,
    category: 'housing',
    paid: false,
    repeat: '1 month 31',
  });
  const second = payPlanned(rows, String(rows[1].id), true);
  expect(second.next).toBe('2027-03-31');
  expect(new Set(second.rows.map((r) => r.id)).size).toBe(3);
});

test('a missed month is still owed: the next one is the month after, also in the past', () => {
  expect(payPlanned([{ ...rent, date: '2026-10-01', repeat: '1 month 1' }], 'r1', true).next).toBe('2026-11-01');
});

test('paid twice makes one next, and two devices make the same row', () => {
  const once = payPlanned([rent], 'r1', true).rows;
  expect(payPlanned(once, 'r1', true).rows).toHaveLength(2);
  expect(payPlanned([rent], 'r1', true).rows).toEqual(once);
});

test('not paid after all: the next goes again, unless it was changed', () => {
  const { rows } = payPlanned([rent], 'r1', true);
  expect(payPlanned(rows, 'r1', false).rows).toEqual([rent]);
  const dearer = rows.map((r) => (r.id === 'r1' ? r : { ...r, amount: 15000 }));
  const back = payPlanned(dearer, 'r1', false).rows;
  expect(back).toHaveLength(2);
  expect(toPlanned(back).map((p) => p.repeat)).toEqual([undefined, '1 month 31']);
});

test('one that does not repeat is only ticked', () => {
  expect(payPlanned([{ ...rent, repeat: undefined }], 'r1', true)).toEqual({
    rows: [{ ...rent, repeat: undefined, paid: true }],
    next: undefined,
  });
});

test('what is due in a month counts each payment that falls in it', () => {
  const planned = toPlanned([
    { id: 'a', item: 'Phone', date: '2026-12-28', amount: 499, repeat: '1 month 28' },
    { id: 'b', item: 'Rent', date: '2027-01-01', amount: 14500, repeat: '1 month 1' },
    { id: 'c', item: 'Boots', date: '2026-12-30', amount: 2391 },
    { id: 'd', item: 'Car', date: '2027-03-15', amount: 9840, repeat: '1 year 15' },
    { id: 'e', item: 'Old', date: '2027-01-05', amount: 100, paid: true },
    { id: 'f', item: 'Tyres', date: '2027-01-20', amount: 1000 },
  ]);
  expect(dueIn(planned, '2027-01')).toBe(499 + 14500 + 1000);
  expect(dueIn(planned, '2027-03')).toBe(499 + 14500 + 9840);
  expect(regularMonthly(planned)).toBe(499 + 14500 + 820);
});
