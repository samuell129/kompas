// Stage 8: the Money page and its pages (owner's drafts stage8-money-hub.png, stage8-money-details.png).
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { EventsProvider } from '../../src/calendar/EventsProvider';
import type { HelperClient } from '../../src/calendar/helperClient';
import { MoneyPageScreen } from '../../src/money/MoneyPageScreen';
import { MoneyScreen } from '../../src/money/MoneyScreen';
import { CsvImportSheet } from '../../src/money/moneySheets';
import { useMoney } from '../../src/money/useMoney';
import { createSettingsService } from '../../src/settings/sharedSettings';
import { deviceStorage } from '../../src/ui/deviceStorage';
import { fieldsOf, withRecords, type Records } from '../tasks/fixtures';

beforeEach(() => {
  jest.useFakeTimers({ advanceTimers: true, now: new Date(2026, 11, 17, 8, 0) });
  deviceStorage.set('kompas.money.prices', null);
});
afterEach(() => jest.useRealTimers());

const tx = (id: string, date: string, amount: number, payee: string, category: string) => ({ id, date, amount, payee, category });
const ids: Record<string, string> = {};

async function seed(r: Records) {
  ids.dec = await r.create('money/transactions', 'money', '2026-12', {
    kind: 'transactions',
    month: '2026-12',
    items: [
      tx('a', '2026-12-16', -1284.5, 'Albert Hypermarket', 'Jídlo'),
      tx('b', '2026-12-15', 68400, 'Firma s.r.o.', 'Příjem'),
      tx('c', '2026-12-14', -329, 'Netflix', 'Předplatné'),
      tx('d', '2026-12-13', -500, 'Trafika', 'Ostatní'),
    ],
  });
  ids.nov = await r.create('money/transactions', 'money', '2026-11', {
    kind: 'transactions',
    month: '2026-11',
    items: [tx('e', '2026-11-20', -700, 'Trafika', 'Ostatní')],
  });
  await r.create('money', 'money', 'budget', {
    kind: 'budget',
    lines: [
      { id: 'b1', category: 'Jídlo', monthly: 10000, yearly: 120000 },
      { id: 'b2', category: 'Předplatné', monthly: 200, yearly: 2400 },
    ],
  });
  ids.planned = await r.create('money', 'money', 'planned', {
    kind: 'planned',
    items: [
      { id: 'p1', item: 'Vánoční dárky', date: '2026-12-20', amount: 3000, category: 'Nákupy' },
      { id: 'p2', item: 'Zubař', date: '2027-01-09', amount: 1500, category: 'Zdraví' },
    ],
  });
  await r.create('money', 'money', 'kids', {
    kind: 'kids',
    accounts: [{ id: 'k1', child: 'Adam', account: 'Stavební spoření', balance: 248000, monthly: 1500, goal: 400000 }],
  });
  ids.stocks = await r.create('money', 'money', 'stocks', {
    kind: 'stocks',
    trades: [
      { id: 't1', side: 'buy', symbol: 'CEZ.PR', name: 'ČEZ', qty: 120, total: 113520 },
      { id: 't2', date: '2026-03-02', side: 'buy', symbol: 'AAPL', qty: 20, total: 86600 },
    ],
  });
}

const helper = (
  prices = jest.fn(async () => ({
    stocks: { 'CEZ.PR': { price: 1004, currency: 'CZK', priceKc: 1004, change: -0.8 } },
    crypto: {},
    missing: ['AAPL'],
    at: '2026-12-17T07:30:00.000Z',
  })),
) => ({ calendars: jest.fn(async () => []), events: jest.fn(async () => []), prices }) as unknown as HelperClient;

test('an empty Money page says how to begin and shows no price notice', async () => {
  await withRecords(async () => undefined, <MoneyScreen onOpen={() => undefined} />);
  expect(screen.getByText('Add an account or import a bank statement to begin')).toBeTruthy();
  expect(screen.getByText('No payments yet: import a bank statement.')).toBeTruthy();
  expect(screen.queryByText(/Prices need the helper/)).toBeNull();
});

test('the Money page: left to spend after planned bills, wealth with prices, and a line for each page', async () => {
  const prices = jest.fn(async () => ({
    stocks: { 'CEZ.PR': { price: 1004, currency: 'CZK', priceKc: 1004, change: -0.8 } },
    crypto: {},
    missing: ['AAPL'],
    at: '2026-12-17T07:30:00.000Z',
  }));
  await withRecords(
    seed,
    <EventsProvider client={helper(prices)}>
      <MoneyScreen onOpen={() => undefined} />
    </EventsProvider>,
  );
  // budget 10 200 − spent in December 2 113,50 − Vánoční dárky 3 000 (Zubař is January)
  expect(screen.getByText('5 087 Kč left to spend in December after planned bills')).toBeTruthy();
  await act(async () => jest.advanceTimersByTimeAsync(10));
  expect(prices).toHaveBeenCalledWith(['AAPL', 'CEZ.PR'], []);
  const wealth = within(screen.getByTestId('money-wealth'));
  // ČEZ 120 × 1 004 + Apple at cost 86 600 + Adam 248 000
  expect(wealth.getByText('455 080 Kč')).toBeTruthy();
  expect(wealth.getByText('▲ 6 960 Kč, +6,1 % on investments')).toBeTruthy();
  expect(wealth.getByText('prices 08:30')).toBeTruthy();
  expect(wealth.getByRole('button', { name: 'Stocks, 207 080 Kč' })).toBeTruthy();
  expect(wealth.getByRole('button', { name: 'Children, 248 000 Kč' })).toBeTruthy();
  expect(wealth.getByRole('button', { name: 'Accounts, None yet' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Budget, 5 087 Kč left' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Planned expenses, 2 bills' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Transactions, 4 this month' })).toBeTruthy();
});

test('Cashflow: what is still to pay, the budget, where the money went and the newest payments lead to their pages', async () => {
  const opened: string[] = [];
  await withRecords(seed, <MoneyPageScreen page="cashflow" onOpen={(h) => opened.push(String(h))} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Planned bills in December, 3 000 Kč' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Left of the 10 200 Kč budget, 5 087 Kč' }));
  await fireEvent.press(screen.getByRole('button', { name: 'All 5' }));
  expect(opened).toEqual(['/money-page/planned', '/money-page/budget', '/money-page/transactions']);
  expect(screen.getByTestId('spending')).toBeTruthy();
  expect(within(screen.getByTestId('latest')).getByText('+68 400,00 Kč')).toBeTruthy();
});

test('Rules are reached from Transactions', async () => {
  const onOpen = jest.fn();
  await withRecords(seed, <MoneyPageScreen page="transactions" onOpen={onOpen} beside />);
  await fireEvent.press(screen.getByRole('button', { name: 'Rules' }));
  expect(onOpen).toHaveBeenCalledWith('/money-page/rules');
});

test('a payment’s category changes from its pill', async () => {
  const { store } = await withRecords(seed, <MoneyPageScreen page="cashflow" onOpen={() => undefined} />);
  await fireEvent.press(within(screen.getByTestId('latest')).getAllByRole('button', { name: 'Category Other' })[0]);
  await fireEvent.press(within(screen.getByTestId('category-picker')).getByRole('button', { name: 'Entertainment' }));
  const items = (await fieldsOf(store, ids.dec)).items as { id: string; category: string }[];
  expect(items.find((x) => x.id === 'd')?.category).toBe('Zábava');
});

test('a rule from the picker changes every payment to that payee, in every month, and goes first in the rules', async () => {
  const { store } = await withRecords(seed, <MoneyPageScreen page="transactions" onOpen={() => undefined} />);
  await fireEvent.press(within(screen.getByTestId('tx-list')).getByRole('button', { name: 'Category Other' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Make a rule for this payee' }));
  await fireEvent.press(within(screen.getByTestId('category-picker')).getByRole('button', { name: 'Entertainment' }));
  await act(async () => jest.advanceTimersByTimeAsync(10));
  const nov = (await fieldsOf(store, ids.nov)).items as { category: string }[];
  expect(nov[0].category).toBe('Zábava');
  const rules = (await store.getAll()).find((x) => x.path === 'money/rules.md');
  expect(rules?.content).toMatch(/rules:\n {2}- id: \S+\n {4}match: trafika\n {4}category: Zábava/);
});

function Import({ read }: { read: () => Promise<Uint8Array | null> }) {
  const money = useMoney();
  return <CsvImportSheet rules={money.rules} onImport={money.importTxs} onClose={() => undefined} read={read} />;
}
const csv = (text: string) => async () => new TextEncoder().encode(text);
const STATEMENT = [
  'Datum zaúčtování;Částka;Název protiúčtu;Zpráva pro příjemce',
  '16.12.2026;-1 284,50;Albert Hypermarket;',
  '02.01.2027;-990,00;Shell;benzín',
  '20.11.2026;-99,00;Spotify;',
].join('\n');

test('bank CSV: the columns are guessed, the first payments shown, each month saved once; the same file again adds nothing', async () => {
  const { store } = await withRecords(async () => undefined, <Import read={csv(STATEMENT)} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Choose a CSV file' }));
  expect(await screen.findByText('3 payments found. The first ones:')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Date Datum zaúčtování' }).props.accessibilityState.selected).toBe(true);
  expect(screen.getByRole('button', { name: 'Category Transport' })).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Import 3' }));
  expect(await screen.findByText('Added 3 payments.')).toBeTruthy();
  const paths = (await store.getAll()).map((x) => x.path).sort();
  expect(paths).toEqual(['money/transactions/2026-11.md', 'money/transactions/2026-12.md', 'money/transactions/2027-01.md']);
});

test('bank CSV twice: nothing new, and it says so', async () => {
  const { store } = await withRecords(async () => undefined, <Import read={csv(STATEMENT)} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Choose a CSV file' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Import 3' }));
  expect(await screen.findByText('Added 3 payments.')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Another file' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Import 3' }));
  expect(await screen.findByText('Nothing new. 3 were already there.')).toBeTruthy();
  const dec = (await store.getAll()).find((x) => x.path === 'money/transactions/2026-12.md');
  expect(dec?.content.match(/- id:/g)).toHaveLength(1);
});

test('selling more than you hold is refused; a buy is saved with its date', async () => {
  const { store } = await withRecords(seed, <MoneyPageScreen page="stocks" onOpen={() => undefined} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Add trade' }));
  const sheet = screen.getByTestId('money-sheet');
  await fireEvent.press(within(sheet).getByRole('button', { name: 'Buy or sell Sell' }));
  await fireEvent.changeText(within(sheet).getByLabelText('Symbol (as on Yahoo Finance)'), 'cez.pr');
  await fireEvent.changeText(within(sheet).getByLabelText('Pieces'), '200');
  await fireEvent.changeText(within(sheet).getByLabelText('Total in Kč, fees included'), '200000');
  await fireEvent.press(within(sheet).getByRole('button', { name: 'Add' }));
  expect(within(sheet).getByText('You hold only 120 of CEZ.PR then.')).toBeTruthy();
  await fireEvent.press(within(sheet).getByRole('button', { name: 'Buy or sell Buy' }));
  await fireEvent.press(within(sheet).getByRole('button', { name: 'Add' }));
  await act(async () => jest.advanceTimersByTimeAsync(10));
  const trades = (await fieldsOf(store, ids.stocks)).trades as { symbol: string; date?: string; qty: number }[];
  expect(trades.at(-1)).toMatchObject({ symbol: 'CEZ.PR', date: '2026-12-17', qty: 200 });
  expect(screen.getByTestId('holdings')).toBeTruthy();
});

test('Planned: groups by due date; the tick marks a bill paid', async () => {
  const { store } = await withRecords(seed, <MoneyPageScreen page="planned" onOpen={() => undefined} />);
  expect(within(screen.getByTestId('planned-This month')).getByText('Vánoční dárky')).toBeTruthy();
  expect(within(screen.getByTestId('planned-Later')).getByText('Zubař')).toBeTruthy();
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Paid: Vánoční dárky' }));
  await act(async () => jest.advanceTimersByTimeAsync(10));
  const items = (await fieldsOf(store, ids.planned)).items as { id: string; paid?: boolean }[];
  expect(items.find((x) => x.id === 'p1')?.paid).toBe(true);
  expect(within(await screen.findByTestId('planned-Paid')).getByText('Vánoční dárky')).toBeTruthy();
});

test('Budget: a line per category with what is spent; a new line is saved', async () => {
  const { store } = await withRecords(seed, <MoneyPageScreen page="budget" onOpen={() => undefined} />);
  expect(within(screen.getByTestId('budget-lines')).getByText('329 Kč of 200 Kč, 129 Kč over')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Add budget line' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Category Transport' }));
  await fireEvent.changeText(screen.getByLabelText('Limit a month in Kč'), '5000');
  await fireEvent.press(screen.getByRole('button', { name: 'Add' }));
  await act(async () => jest.advanceTimersByTimeAsync(10));
  const file = (await store.getAll()).find((x) => x.path === 'money/budget.md');
  expect(file?.content).toContain('category: Doprava');
  expect(file?.content).toContain('yearly: 60000');
});

test('Children: the goal, when it is reached, and the balance in 1, 5 and 10 years', async () => {
  await withRecords(seed, <MoneyPageScreen page="children" onOpen={() => undefined} />);
  const adam = screen.getByTestId('child-Adam');
  expect(within(adam).getByText('Goal 400 000 Kč, goal in about 9 years (Jun 2035)')).toBeTruthy();
  expect(within(adam).getByText('428 000 Kč')).toBeTruthy();
});

test('an empty Money page shows no 0 Kč totals: wealth and cashflow say what to add instead', async () => {
  await withRecords(async () => undefined, <MoneyScreen onOpen={() => undefined} />);
  expect(screen.getByText('Nothing to add up yet: add an account or a trade.')).toBeTruthy();
  expect(screen.queryByText('Income')).toBeNull();
  expect(screen.queryByLabelText('Cashflow period')).toBeNull();
});

test('Rearrange moves and hides Money’s lines for both devices; Done ends it', async () => {
  const { store } = await withRecords(seed, <MoneyScreen onOpen={() => undefined} />);
  const layout = async () => (await createSettingsService(store).get()).moneyLayout;
  const shown = () => screen.getAllByTestId(/^money-(accounts|stocks|crypto|budget|notes)$/).map((x) => x.props.testID);
  expect(screen.queryByRole('button', { name: 'Hide Crypto' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Rearrange' }));
  // Accounts, (Cashflow, of the other group,) Stocks: one press goes past it.
  await fireEvent.press(screen.getByRole('button', { name: 'Move Stocks' }));
  await fireEvent.press(screen.getByRole('menuitem', { name: 'Move up' }));
  await waitFor(() => expect(shown()).toEqual(['money-stocks', 'money-accounts', 'money-crypto', 'money-budget', 'money-notes']));
  await fireEvent.press(screen.getByRole('button', { name: 'Hide Crypto' }));
  expect(await screen.findByRole('button', { name: 'Show Crypto' })).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
  expect(shown()).toEqual(['money-stocks', 'money-accounts', 'money-budget', 'money-notes']);
  expect(screen.queryByRole('button', { name: 'Show Crypto' })).toBeNull();
  expect((await layout()).hidden).toEqual(['crypto']);
});
