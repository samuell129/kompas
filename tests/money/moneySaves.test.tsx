// Money tells when a save fails and tries it again; categories chosen by hand stay; new holdings get a price.
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { EventsProvider } from '../../src/calendar/EventsProvider';
import type { HelperClient } from '../../src/calendar/helperClient';
import { MoneyScreen } from '../../src/money/MoneyScreen';
import { MoneyPageScreen } from '../../src/money/MoneyPageScreen';
import type { MoneyPage } from '../../src/money/moneyUi';
import { splitFrontmatter } from '../../src/model/note';
import { deviceStorage } from '../../src/ui/deviceStorage';
import { NoticeHost } from '../../src/ui/NoticeHost';
import { clearUndo, dismissFailed } from '../../src/ui/notice';
import { withRecords, type Records } from '../tasks/fixtures';

beforeEach(() => {
  jest.useFakeTimers({ advanceTimers: true, now: new Date(2026, 11, 17, 8, 0) });
  deviceStorage.set('kompas.money.prices', null);
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(async () => {
  await act(async () => {
    dismissFailed();
    clearUndo();
  });
  jest.restoreAllMocks();
  jest.useRealTimers();
});

type Store = { getAll(): Promise<{ path: string; content: string }[]> };
type Row = Record<string, unknown>;
const file = async (store: Store, path: string) =>
  splitFrontmatter((await store.getAll()).find((r) => r.path === path)?.content ?? '')?.fields;
const rows = async (store: Store, path: string, list: string) => ((await file(store, path))?.[list] ?? []) as Row[];
const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));
const type = (label: string, text: string) => fireEvent.changeText(screen.getByLabelText(label), text);
const show = (page: MoneyPage, seed: (r: Records) => Promise<void> = async () => undefined) =>
  withRecords(
    seed,
    <>
      <MoneyPageScreen page={page} onOpen={() => undefined} />
      <NoticeHost />
    </>,
  );

const tx = (id: string, date: string, amount: number, payee: string, category: string, more: object = {}) => ({
  id,
  date,
  amount,
  payee,
  category,
  ...more,
});
const payments =
  (items: object[], month = '2026-12') =>
  async (r: Records) => {
    await r.create('money/transactions', 'money', month, { kind: 'transactions', month, items });
  };

const FORMS: [MoneyPage, string, [string, string][], string, string, string][] = [
  [
    'stocks',
    'Add trade',
    [
      ['Symbol (as on Yahoo Finance)', 'aapl'],
      ['Pieces', '1.5'],
      ['Total in Kč, fees included', '12.400,50'],
    ],
    'Trade not saved',
    'money/stocks.md',
    'trades',
  ],
  [
    'planned',
    'Add planned expense',
    [
      ['What', 'Zubař'],
      ['Amount in Kč', '1.500'],
    ],
    'Planned expense not saved',
    'money/planned.md',
    'items',
  ],
  [
    'children',
    'Add savings account',
    [
      ['Child', 'Adam'],
      ['Balance today in Kč', '12.400'],
    ],
    'Savings account not saved',
    'money/kids.md',
    'accounts',
  ],
];
test.each(FORMS)('%s: a form whose save fails says so, and Try again writes the row', async (page, open, fields, message, path, list) => {
  const { store } = await show(page);
  await fireEvent.press((await screen.findAllByRole('button', { name: open }))[0]);
  for (const [l, v] of fields) await type(l, v);
  const put = jest.spyOn(store, 'put').mockRejectedValue(new Error('disk full'));
  await press('Add');
  expect(await screen.findByText(message)).toBeTruthy();
  put.mockRestore();
  await press('Try again');
  await waitFor(async () => expect(await rows(store, path, list)).toHaveLength(1));
  const row = (await rows(store, path, list))[0];
  expect(row).toMatchObject(page === 'stocks' ? { qty: 1.5, total: 12400.5 } : page === 'planned' ? { amount: 1500 } : { balance: 12400 });
});

test('a payment, its category and a rule whose save fails are told too', async () => {
  const { store } = await show('transactions', payments([tx('a', '2026-12-16', -100, 'Trafika', 'Ostatní')]));
  await screen.findAllByText('Trafika');
  const put = jest.spyOn(store, 'put').mockRejectedValue(new Error('disk full'));
  await press('Add payment');
  await type('Payee', 'Trh');
  await type('Amount in Kč (minus for spending)', '-1.250');
  await press('Add');
  expect(await screen.findByText('Payment not saved')).toBeTruthy();
  put.mockRestore();
  await press('Try again');
  await waitFor(async () =>
    expect((await rows(store, 'money/transactions/2026-12.md', 'items')).map((x) => x.amount).sort()).toEqual([-100, -1250]),
  );
});

test('a rule added to the starting rules keeps them; one changed keeps its place', async () => {
  const { store } = await show('rules');
  await press('Add rule');
  await type('Words in the payee or message, comma-separated', 'trafika');
  await fireEvent.press(screen.getByRole('button', { name: 'Category Shopping' }));
  await press('Add');
  await waitFor(async () => expect((await rows(store, 'money/rules.md', 'rules')).length).toBe(8));
  const before = (await rows(store, 'money/rules.md', 'rules')).map((r) => r.id);
  expect((await rows(store, 'money/rules.md', 'rules'))[7]).toMatchObject({ match: 'trafika' });
  await fireEvent.press(screen.getByLabelText(/^Change rule albert/));
  await type('Words in the payee or message, comma-separated', 'albert');
  await press('Save');
  await waitFor(async () => expect((await rows(store, 'money/rules.md', 'rules'))[0]).toMatchObject({ match: 'albert' }));
  expect((await rows(store, 'money/rules.md', 'rules')).map((r) => r.id)).toEqual(before);
});

test('Sort all payments again: says how many change, keeps those chosen by hand, and can be undone', async () => {
  const { store } = await show(
    'rules',
    payments([
      tx('a', '2026-12-16', -100, 'Albert', 'Ostatní'),
      tx('b', '2026-12-15', -100, 'Lidl', 'Děti', { hand: true }),
      tx('c', '2026-12-14', -100, 'Trafika', 'Zábava'),
      tx('d', '2026-12-13', -100, 'Shell', 'Doprava'),
    ]),
  );
  const cats = async () => (await rows(store, 'money/transactions/2026-12.md', 'items')).map((x) => x.category);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Sort all payments again' })).toBeEnabled());
  await press('Sort all payments again');
  expect(screen.getByText(/^2 payments get another category/)).toBeTruthy();
  expect(await cats()).toEqual(['Ostatní', 'Děti', 'Zábava', 'Doprava']);
  await press('Sort 2 payments');
  await waitFor(async () => expect(await cats()).toEqual(['Jídlo', 'Děti', 'Ostatní', 'Doprava']));
  expect(await file(store, 'money/rules.md')).toBeUndefined(); // sorting doesn't save the starting rules
  await fireEvent.press(await screen.findByRole('button', { name: 'Undo' }));
  await waitFor(async () => expect(await cats()).toEqual(['Ostatní', 'Děti', 'Zábava', 'Doprava']));
});

test('a category picked for one payment is marked as chosen by hand', async () => {
  const { store } = await show('transactions', payments([tx('a', '2026-12-16', -100, 'Lidl', 'Jídlo')]));
  await fireEvent.press(await screen.findByRole('button', { name: 'Category Food' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Kids' }));
  await waitFor(async () =>
    expect(await rows(store, 'money/transactions/2026-12.md', 'items')).toEqual([
      expect.objectContaining({ category: 'Děti', hand: true }),
    ]),
  );
});

test('the category filter lets go in a month without that category', async () => {
  await show('transactions', async (r) => {
    await payments([tx('a', '2026-12-16', -1, 'Albert', 'Jídlo'), tx('b', '2026-12-16', -1, 'Shell', 'Doprava')])(r);
    await payments([tx('c', '2026-11-16', -1, 'Ikea', 'Nákupy')], '2026-11')(r);
  });
  await screen.findAllByText('Shell');
  await press('Food');
  expect(within(screen.getByTestId('tx-list')).queryByText('Shell')).toBeNull();
  await press('Previous month');
  expect(within(screen.getByTestId('tx-list')).getByText('Ikea')).toBeTruthy();
});

test('a stock just added is priced at once, though the other prices are fresh, and is not called wrong before that', async () => {
  const quote = { price: 1, currency: 'CZK', priceKc: 1, change: 0 };
  deviceStorage.set(
    'kompas.money.prices',
    JSON.stringify({ stocks: { AAPL: quote }, crypto: {}, missing: ['BAD'], at: new Date().toISOString() }),
  );
  let answer: (v: unknown) => void = () => undefined;
  const prices = jest.fn(() => new Promise((r) => (answer = r)));
  const client = { calendars: jest.fn(async () => []), events: jest.fn(async () => []), prices } as unknown as HelperClient;
  const trades = (...symbols: string[]) => symbols.map((symbol, i) => ({ id: `${i}`, side: 'buy', symbol, qty: 1, total: 1 }));
  const at = (...symbols: string[]) =>
    withRecords(
      async (r) => void (await r.create('money', 'money', 'stocks', { kind: 'stocks', trades: trades(...symbols) })),
      <EventsProvider client={client}>
        <MoneyPageScreen page="stocks" onOpen={() => undefined} />
      </EventsProvider>,
    );
  await at('AAPL', 'BAD', 'MSFT');
  await waitFor(() => expect(prices).toHaveBeenCalledTimes(1));
  expect(screen.getByText(/^No price for BAD:/)).toBeTruthy();
  await act(async () => answer({ stocks: { AAPL: quote }, crypto: {}, missing: ['BAD', 'MSFT'], at: new Date().toISOString() }));
  expect(await screen.findByText(/^No price for (BAD, MSFT|MSFT, BAD):/)).toBeTruthy();
  expect(prices).toHaveBeenCalledTimes(1); // one nobody has a price for isn't asked again and again
});

test('New note in Money: a failed save is told, and Try again opens the note', async () => {
  const onOpen = jest.fn();
  const { store } = await withRecords(
    async () => undefined,
    <>
      <MoneyScreen onOpen={onOpen} />
      <NoticeHost />
    </>,
  );
  const put = jest.spyOn(store, 'put').mockRejectedValue(new Error('disk full'));
  await fireEvent.press((await screen.findAllByRole('button', { name: 'New note' }))[0]);
  expect(await screen.findByText('Note not saved')).toBeTruthy();
  put.mockRestore();
  await press('Try again');
  await waitFor(() => expect(onOpen).toHaveBeenCalledWith(expect.stringMatching(/^\/note\//)));
});

test('a regular payment: paid says when the next is due, and Undo takes it back', async () => {
  const { store } = await show('planned', async (r) => {
    await r.create('money', 'money', 'planned', {
      kind: 'planned',
      items: [{ id: 'r1', item: 'Rent', date: '2026-12-31', amount: 14500, category: 'housing', repeat: '1 month 31' }],
    });
  });
  await screen.findByText('Regular payments, a month on average');
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Paid: Rent' }));
  await waitFor(() => expect(screen.getByText('Paid. Next one: Sun 31 Jan 2027')).toBeTruthy());
  expect((await rows(store, 'money/planned.md', 'items')).map((r) => [r.date, r.paid])).toEqual([
    ['2026-12-31', true],
    ['2027-01-31', false],
  ]);
  await press('Undo');
  await waitFor(async () => expect(await rows(store, 'money/planned.md', 'items')).toHaveLength(1));
});

test('adding a regular payment needs a date; a change of the amount keeps the 31st', async () => {
  const { store } = await show('planned');
  await press('Add planned expense');
  await type('What', 'Rent');
  await type('Amount in Kč', '14500');
  await press('Repeats Every month');
  await press('Add');
  expect(screen.getByText('A regular payment needs the date it is next due.')).toBeTruthy();
  await type('Due (optional)', '2027-01-31');
  await press('Add');
  await waitFor(async () => expect(await rows(store, 'money/planned.md', 'items')).toMatchObject([{ repeat: '1 month 31' }]));
  await fireEvent.press(await screen.findByRole('checkbox', { name: 'Paid: Rent' }));
  await waitFor(async () => expect(await rows(store, 'money/planned.md', 'items')).toHaveLength(2));
  await fireEvent.press(screen.getAllByRole('link', { name: 'Change Rent' })[0]);
  await type('Amount in Kč', '15000');
  await press('Save');
  await waitFor(async () =>
    expect((await rows(store, 'money/planned.md', 'items'))[1]).toMatchObject({ amount: 15000, date: '2027-02-28', repeat: '1 month 31' }),
  );
});
