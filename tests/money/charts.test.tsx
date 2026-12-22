// Money's charts you can touch: the months of the cashflow and the ring of spending.
import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { Cashflow, SpendingRing, TwelveMonths } from '../../src/money/charts';
import type { Tx } from '../../src/money/moneyModel';
import { slicePath } from '../../src/money/slicePath';
import { withRecords } from '../tasks/fixtures';
import * as slide from '../../src/ui/ChartSlide';

const tx = (id: string, date: string, amount: number, category = 'Jídlo') => ({ id, date, amount, category, payee: '', note: '' }) as unknown as Tx;
const TXS = [tx('1', '2026-12-02', 50000, 'Příjem'), tx('2', '2026-12-05', -20000), tx('3', '2026-07-05', -60000), tx('4', '2026-07-01', 10000, 'Příjem')];
const plain = (s: string) => s.replace(/\s/g, ' ');
const value = () => plain(screen.getByLabelText('Income and expenses per month').props['aria-valuetext'] ?? screen.getByLabelText('Income and expenses per month').props.accessibilityValue?.text);

let pick: (i: number) => void = () => undefined;
beforeEach(() => {
  const Real = slide.ChartSlide;
  jest.spyOn(slide, 'ChartSlide').mockImplementation((p) => {
    pick = p.onPick;
    return Real(p);
  });
});
afterEach(() => jest.restoreAllMocks());

test('Cashflow: this month, the touched month with its line, and the year', async () => {
  await withRecords(async () => undefined, <Cashflow txs={TXS} month="2026-12" />);
  expect(screen.getByText('December 2026')).toBeTruthy();
  expect(value()).toBe('December 2026: income 50 000 Kč, expenses 20 000 Kč, saved 30 000 Kč');
  expect(screen.queryByTestId('flow-level')).toBeNull();
  await act(async () => pick(6));
  expect(screen.getByText('July 2026')).toBeTruthy();
  expect(value()).toBe('July 2026: income 10 000 Kč, expenses 60 000 Kč, saved −50 000 Kč'.replace('−', value().includes('−') ? '−' : '-'));
  expect(plain(within(screen.getByTestId('flow-level')).getByText(/Expenses/).props.children)).toBe('Expenses 60 000 Kč');
  await act(async () => pick(-1));
  await fireEvent.press(screen.getByText('12 months'));
  expect(screen.getByText('January 2026 to December 2026')).toBeTruthy();
  expect(value()).toMatch(/income 60 000 Kč, expenses 80 000 Kč/);
});

test('Transactions’ 12 months: amounts of the page’s month, then of the touched one', async () => {
  await withRecords(async () => undefined, <TwelveMonths txs={TXS} month="2026-12" />);
  expect(screen.getByText(/^20\s000\sKč$/)).toBeTruthy();
  await act(async () => pick(6));
  expect(screen.getByText('July 2026')).toBeTruthy();
  expect(screen.getByText(/^60\s000\sKč$/)).toBeTruthy();
});

const NAMES = ['Bydlení', 'Jídlo', 'Doprava', 'Děti', 'Nákupy', 'Zábava', 'Předplatné', 'Zdraví'];
const spending = (n: number) => NAMES.slice(0, n).map((category, i) => ({ category, spent: 1000 - i * 100 }));
const buttons = () => screen.getAllByRole('button').map((b) => plain(b.props.accessibilityLabel));

test('a name shows its amount in the middle; again, and the total is back', async () => {
  await withRecords(async () => undefined, <SpendingRing spending={spending(3)} />);
  expect(screen.getByLabelText(/^2\s700\sKč spent$/)).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: /^Food/ }));
  expect(screen.getByLabelText(/^Food 900\sKč, 33 %$/)).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: /^Food/ }));
  expect(screen.getByLabelText(/^2\s700\sKč spent$/)).toBeTruthy();
});

test('more than seven categories: the smallest wait behind one row', async () => {
  await withRecords(async () => undefined, <SpendingRing spending={spending(8)} />);
  expect(buttons()).toHaveLength(7);
  await fireEvent.press(screen.getByRole('button', { name: 'Show 2 smaller' }));
  expect(buttons()).toHaveLength(8);
});

test('seven are all named, never "1 smaller"', async () => {
  await withRecords(async () => undefined, <SpendingRing spending={spending(7)} />);
  expect(buttons()).toHaveLength(7);
  expect(screen.queryByText(/smaller/)).toBeNull();
});

test('a slice stays inside its angles, however thin; a big one takes the long way round', () => {
  for (const [a, b] of [[0, 0.004], [0, 0.03], [1, 1.2], [0.5, 5.5]]) {
    const { d, stroke } = slicePath(a, b, 54, 73, 74);
    expect(d).not.toMatch(/NaN/);
    expect(stroke).toBeGreaterThan(0);
    for (const [x, y] of [...d.matchAll(/(?:M|L|1 |0 (?=\d+\.\d+ \d+\.\d+))(\d+\.\d+) (\d+\.\d+)/g)].map((m) => [Number(m[1]), Number(m[2])])) {
      const angle = (Math.atan2(x - 74, 74 - y) + 2 * Math.PI) % (2 * Math.PI);
      expect(angle).toBeGreaterThanOrEqual(a - 0.001);
      expect(angle).toBeLessThanOrEqual(b + 0.001);
    }
  }
  expect(slicePath(0.5, 5.5, 54, 73, 74).d).toMatch(/A69 69 0 1 1/);
});
