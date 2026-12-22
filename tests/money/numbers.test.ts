// Amounts, categories and bank statements read the way a Czech person writes them.
import {
  DEFAULT_RULES,
  amount,
  categorize,
  foreignPayments,
  guessColumns,
  num,
  parseAmount,
  parseCsv,
  parseNumber,
  rowsToTxs,
} from '../../src/money/moneyModel';

test('typed amounts: a dot, a space or a comma between thousands, a comma or a dot before the hellers', () => {
  const read = ['12.400,50', '12 400,50', '12,400.50', '12.400', '1.284.650', '12400.5', '12,4', '−250', '250,-', '1 000 Kč', '0.123'];
  expect(read.map(amount)).toEqual([12400.5, 12400.5, 12400.5, 12400, 1284650, 12400.5, 12.4, -250, 250, 1000, 0.123]);
});

test('pieces and coins keep three decimals: 1.234 is not a thousand', () => {
  expect(['1.234', '0,00012345', '1e-7', '1.234,5'].map(num)).toEqual([1.234, 0.00012345, 1e-7, 1234.5]);
});

test('what is not a number is refused, not cut short', () => {
  for (const x of ['abc', '12x', '1.2.3', '1,2,3', '12,40,50', '', '-', '10-20']) expect(parseNumber(x, 'dot')).toBeNaN();
  expect(num('12 pieces')).toBe(12); // an old hand-edited file still reads as before
});

test('a rule’s word is not found inside another word, and the payee counts before the message', () => {
  const cat = (payee: string, note = '') => categorize(payee, note, -100, DEFAULT_RULES);
  expect(cat('Smolík')).toBe('Ostatní');
  expect(cat('Alza.cz', 'Platba na internetu')).toBe('Nákupy');
  expect(cat('Platba kartou na internetu ALZA.CZ')).toBe('Nákupy');
  expect(cat('Molnár')).toBe('Ostatní');
  expect(cat('MOL Brno')).toBe('Doprava');
  expect(cat('O2 Czech Republic')).toBe('Bydlení');
  // endings still count: Czech bends its words
  expect(cat('Jan Novák', 'nájemné 12/2026')).toBe('Bydlení');
  expect(cat('Pražská plynárenská')).toBe('Bydlení');
  expect(cat('GOOGLE *YouTube')).toBe('Předplatné');
});

test('a statement with a title line that holds a comma', () => {
  const rows = parseCsv(
    'Výpis z účtu, prosinec, 2026\nObdobí: 1.12.2026 - 31.12.2026\n\nDatum;Částka;Měna;Protistrana\n16.12.2026;-1 284,50;CZK;Albert\n',
  );
  const cols = guessColumns(rows);
  expect(cols).toMatchObject({ date: 0, amount: 1, currency: 2, payee: 3 });
  expect(rowsToTxs(rows, cols, DEFAULT_RULES)).toEqual([expect.objectContaining({ date: '2026-12-16', amount: -1284.5, payee: 'Albert' })]);
});

test('payments in euros are left out and counted, never taken as Kč', () => {
  const rows = parseCsv(
    'Datum;Částka;Měna;Protistrana\n16.12.2026;-10,00;EUR;Hotel\n17.12.2026;-20,00;CZK;Albert\n18.12.2026;-5;eur;Bar\n19.12.2026;-6;;Trh\n',
  );
  const cols = guessColumns(rows);
  expect(rowsToTxs(rows, cols, []).map((t) => t.payee)).toEqual(['Albert', 'Trh']);
  expect(foreignPayments(rows, cols)).toEqual({ EUR: 2 });
  // the column can be switched off when the guess is wrong
  expect(rowsToTxs(rows, { ...cols, currency: -1 }, []).length).toBe(4);
});

test('the currency written in the amount or in its heading counts too', () => {
  const cell = parseCsv('Datum;Částka;Protistrana\n16.12.2026;-10,00 EUR;Hotel\n17.12.2026;-20,00 Kč;Albert\n18.12.2026;€5.00;Bar\n');
  expect(rowsToTxs(cell, guessColumns(cell), []).map((t) => t.payee)).toEqual(['Albert']);
  expect(foreignPayments(cell, guessColumns(cell))).toEqual({ EUR: 2 });
  const head = parseCsv('Datum;Částka (EUR);Protistrana\n16.12.2026;-10,00;Hotel\n');
  expect(foreignPayments(head, guessColumns(head))).toEqual({ EUR: 1 });
});

test('the account’s currency is read, not the currency the shop charged', () => {
  const rows = parseCsv('Datum;Originální měna;Originální částka;Částka;Měna účtu;Protistrana\n16.12.2026;EUR;-10,00;-250,00;CZK;Hotel\n');
  const cols = guessColumns(rows);
  expect(cols).toMatchObject({ amount: 3, currency: 4 });
  expect(rowsToTxs(rows, cols, [])).toEqual([expect.objectContaining({ amount: -250 })]);
});

test('amounts in a statement', () => {
  expect(['1.284.650,00', '12.400', '-1,250.00', '12,5'].map(parseAmount)).toEqual([1284650, 12400, -1250, 12.5]);
});
