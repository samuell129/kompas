// Stage 8: the Money model (inventory 7).
import {
  DEFAULT_RULES,
  categorize,
  decodeCsv,
  flowOf,
  goalIn,
  goalMonth,
  guessColumns,
  kc,
  lastMonths,
  leftToSpend,
  mergeTxs,
  monthsToGoal,
  parseAmount,
  parseCsv,
  parseDate,
  plannedGroup,
  positions,
  rowsToTxs,
  shiftMonth,
  spendingByCategory,
  toTrades,
  topPayees,
  totals,
  valued,
  type Tx,
} from '../../src/money/moneyModel';

test('amounts in Kč with a real minus and spaces', () => {
  expect(kc(1284650)).toBe('1 284 650 Kč');
  expect(kc(-1284.5, 2)).toBe('−1 284,50 Kč');
});

test('categories: income, the first matching rule, else Ostatní', () => {
  expect(categorize('Firma s.r.o.', 'Mzda', 68400, DEFAULT_RULES)).toBe('Příjem');
  expect(categorize('ALBERT HYPERMARKET', '', -120, DEFAULT_RULES)).toBe('Jídlo');
  expect(categorize('Dr.Max lékárna', '', -80, DEFAULT_RULES)).toBe('Zdraví');
  expect(categorize('PRE distribuce', '', -900, DEFAULT_RULES)).toBe('Bydlení');
  expect(categorize('Neznámý', '', -10, DEFAULT_RULES)).toBe('Ostatní');
});

test('amounts and dates as Czech banks write them', () => {
  expect(parseAmount('−1 284,50 Kč')).toBe(-1284.5);
  expect(parseAmount('1.284,50')).toBe(1284.5);
  expect(parseAmount('1,284.50')).toBe(1284.5);
  expect(parseAmount('-250 CZK')).toBe(-250);
  expect(parseAmount('abc')).toBeNaN();
  expect(parseDate('16.12.2026')).toBe('2026-12-16');
  expect(parseDate('6. 1. 2027')).toBe('2027-01-06');
  expect(parseDate('2026-12-16T10:00')).toBe('2026-12-16');
  expect(parseDate('x')).toBe('');
});

const CSV = [
  'Výpis z účtu;;;;',
  'Číslo účtu;123/0800;;;',
  'Datum zaúčtování;Částka;Číslo protiúčtu;Název protiúčtu;Zpráva pro příjemce',
  '16.12.2026;"-1 284,50";;Albert Hypermarket;Platba kartou',
  '15.12.2026;68 400,00;123/0100;Firma s.r.o.;"Mzda ""12/2026"""',
  '15.12.2026;-35,00;;Lidl;',
  '15.12.2026;-35,00;;Lidl;',
  ';;;;',
  '14.12.2026;0;;Nic;',
].join('\r\n');

test('a bank CSV: preamble skipped, columns guessed, quotes, same line twice = two payments', () => {
  const rows = parseCsv(CSV);
  const cols = guessColumns(rows);
  expect(cols).toEqual({ headerRow: 2, date: 0, amount: 1, payee: 3, note: 4, currency: -1 });
  const txs = rowsToTxs(rows, cols, DEFAULT_RULES);
  expect(txs.map((t) => [t.date, t.amount, t.payee, t.category])).toEqual([
    ['2026-12-16', -1284.5, 'Albert Hypermarket', 'Jídlo'],
    ['2026-12-15', 68400, 'Firma s.r.o.', 'Příjem'],
    ['2026-12-15', -35, 'Lidl', 'Jídlo'],
    ['2026-12-15', -35, 'Lidl', 'Jídlo'],
  ]);
  expect(txs[1].note).toBe('Mzda "12/2026"');
  expect(new Set(txs.map((t) => t.id)).size).toBe(4);
  // the same statement again gives the same ids, so nothing is added twice
  expect(rowsToTxs(parseCsv(CSV), cols, DEFAULT_RULES).map((t) => t.id)).toEqual(txs.map((t) => t.id));
  const merged = mergeTxs(txs.slice(0, 2), txs);
  expect(merged.added).toBe(2);
  expect(merged.items).toHaveLength(4);
});

test('comma-separated English export and a Windows-1250 file', () => {
  const rows = parseCsv('Date,Amount,Counterparty,Message\n2026-12-01,"-1,250.00",Shell,fuel\n');
  expect(guessColumns(rows)).toMatchObject({ headerRow: 0, date: 0, amount: 1, payee: 2, note: 3 });
  // "Částka" in Windows-1250: Č = 0xC8, á = 0xE1
  const bytes = new Uint8Array([0xc8, 0xe1, 0x73, 0x74, 0x6b, 0x61]);
  expect(decodeCsv(bytes)).toBe('Částka');
});

const tx = (date: string, amount: number, category: string, payee = 'x'): Tx => ({
  id: `${date}${amount}${payee}`,
  date,
  amount,
  payee,
  note: '',
  category,
});

test('cashflow, spending, payees and what is left to spend', () => {
  const txs = [
    tx('2026-12-15', 68400, 'Příjem'),
    tx('2026-12-10', -1200, 'Jídlo', 'Albert'),
    tx('2026-12-11', -800, 'Jídlo', 'Albert'),
    tx('2026-12-12', -3000, 'Bydlení', 'ČEZ'),
    tx('2026-11-30', -500, 'Jídlo'),
  ];
  expect(flowOf('2026-12', txs)).toEqual({ month: '2026-12', income: 68400, expenses: 5000, saved: 63400 });
  expect(spendingByCategory(txs.filter((t) => t.date >= '2026-12'))).toEqual([
    { category: 'Bydlení', spent: 3000 },
    { category: 'Jídlo', spent: 2000 },
  ]);
  expect(topPayees(txs.filter((t) => t.date >= '2026-12'))[1]).toEqual({ payee: 'Albert', count: 2, spent: 2000 });
  const lines = [{ id: '1', category: 'Jídlo', monthly: 10000, yearly: 120000 }];
  const planned = [
    { id: 'a', item: 'Dárky', date: '2026-12-20', amount: 3000, category: 'Nákupy', paid: false },
    { id: 'b', item: 'Starý', date: '2026-12-01', amount: 999, category: '', paid: false },
    { id: 'c', item: 'Leden', date: '2027-01-05', amount: 500, category: '', paid: false },
  ];
  expect(leftToSpend(lines, txs, planned, '2026-12-17')).toBe(2000);
  expect(leftToSpend([], txs, planned, '2026-12-17')).toBeNull();
  expect(plannedGroup(planned[1], '2026-12-17')).toBe('Overdue');
  expect(plannedGroup(planned[0], '2026-12-17')).toBe('This month');
  expect(plannedGroup(planned[2], '2026-12-17')).toBe('Later');
});

test('months: 12 back, oldest first; shifting across a year', () => {
  expect(lastMonths('2026-03', 4)).toEqual(['2025-12', '2026-01', '2026-02', '2026-03']);
  expect(shiftMonth('2026-12', 1)).toBe('2027-01');
  expect(shiftMonth('2026-01', -1)).toBe('2025-12');
});

test('positions: average cost, sales capped at what is held, gain on sales; opening balance first', () => {
  const trades = toTrades([
    { date: '2026-02-01', side: 'buy', symbol: 'cez.pr', qty: 10, total: 10000 },
    { side: 'buy', symbol: 'CEZ.PR', qty: 10, total: 8000, name: 'ČEZ' }, // opening balance
    { date: '2026-06-01', side: 'sell', symbol: 'CEZ.PR', qty: 5, total: 6000 },
    { date: '2026-07-01', side: 'sell', symbol: 'AAPL', qty: 1, total: 100 }, // nothing held
  ]);
  const [cez, aapl] = positions(trades);
  expect(cez).toMatchObject({ symbol: 'CEZ.PR', name: 'ČEZ', qty: 15, cost: 13500, realised: 1500, trades: 3 });
  expect(aapl).toMatchObject({ qty: 0, realised: 0 });
  const v = valued(positions(trades), { 'CEZ.PR': { price: 1000, currency: 'CZK', priceKc: 1000, change: -0.8 } });
  expect(v).toHaveLength(1);
  expect(v[0]).toMatchObject({ value: 15000, gain: 1500 });
  expect(totals(v, positions(trades))).toMatchObject({ value: 15000, cost: 13500, gain: 1500, realised: 1500 });
});

test('a child’s goal: months, words and the month it is reached', () => {
  const a = { id: '1', child: 'Adam', account: 'Spoření', balance: 248000, monthly: 1500, goal: 400000 };
  expect(monthsToGoal(a)).toBe(102);
  expect(goalIn(102)).toBe('goal in about 9 years');
  expect(goalIn(5)).toBe('goal in about 5 months');
  expect(goalMonth(102, '2026-12-17')).toBe('Jun 2035');
  expect(monthsToGoal({ ...a, monthly: 0 })).toBeNull();
});
