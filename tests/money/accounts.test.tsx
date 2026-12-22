// Accounts in Money (owner's draft A, docs/mockups/add-account.png): bank money, cash and loans, added by
// one form whose fields follow the type, counted in Total wealth, with the balance typed by hand.
import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { accountLine, accountTotals, toBankAccounts, updatedAgo, type BankAccount } from '../../src/money/accounts';
import { MoneyScreen } from '../../src/money/MoneyScreen';
import { NoticeHost } from '../../src/ui/NoticeHost';
import { dismissFailed } from '../../src/ui/notice';
import { splitFrontmatter } from '../../src/model/note';
import { withRecords, type Records } from '../tasks/fixtures';

beforeEach(() => jest.useFakeTimers({ advanceTimers: true, now: new Date(2026, 11, 22, 8, 0) }));
afterEach(() => {
  dismissFailed();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

const acc = (x: Partial<BankAccount>): BankAccount => ({
  id: 'a',
  type: 'current',
  name: 'Everyday',
  bank: '',
  balance: 0,
  monthly: 0,
  goal: 0,
  updated: '2026-12-22',
  ...x,
});

test('a hand-edited file: unknown types, missing names and bad numbers do no harm; a loan is always owed', () => {
  expect(
    toBankAccounts([
      { id: '1', type: 'savings', name: 'Rainy day', balance: '180 000' },
      { id: '2', type: 'yacht', name: 'X', balance: 'lots' },
      { id: '3', type: 'loan', name: 'Mortgage', balance: -1250000 },
      { id: '4', type: 'cash' },
      'nonsense',
    ]).map((a) => [a.type, a.name, a.balance]),
  ).toEqual([
    ['savings', 'Rainy day', 180000],
    ['current', 'X', 0],
    ['loan', 'Mortgage', 1250000],
  ]);
  expect(toBankAccounts(undefined)).toEqual([]);
});

test('loans are kept apart from money; an overdraft lowers it', () => {
  const list = [acc({ balance: 100 }), acc({ type: 'cash', balance: 50 }), acc({ balance: -30 }), acc({ type: 'loan', balance: 1000 })];
  expect(accountTotals(list)).toEqual({ money: 120, loans: 1000 });
});

test('the line under an account', () => {
  const today = '2026-12-22';
  expect(updatedAgo('2026-12-22', today)).toBe('updated today');
  expect(updatedAgo('2026-12-21', today)).toBe('updated yesterday');
  expect(updatedAgo('2026-11-11', today)).toBe('updated 41 days ago');
  expect(updatedAgo('', today)).toBe('');
  expect(accountLine(acc({ bank: 'Fio' }), today)).toBe('Current, Fio, updated today');
  expect(accountLine(acc({ type: 'savings', balance: 180000, goal: 300000 }), today)).toBe('Savings, 60 % of the goal');
  const saved = (balance: number) => accountLine(acc({ type: 'savings', balance, goal: 1000 }), today);
  expect([saved(1000), saved(5000), saved(999), saved(-50)]).toEqual([
    'Savings, goal reached',
    'Savings, goal reached',
    'Savings, 99 % of the goal',
    'Savings, 0 % of the goal',
  ]);
  expect(accountLine(acc({ type: 'loan', monthly: 14200 }), today)).toMatch(/^Loan, 14\s200\sKč a month$/);
});

const type = (label: string, text: string) => fireEvent.changeText(screen.getByLabelText(label), text);
const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));
const list = async (store: { getAll(): Promise<{ path: string; content: string }[]> }, file: string) =>
  (splitFrontmatter((await store.getAll()).find((r) => r.path === `money/${file}.md`)?.content ?? '')?.fields.accounts ?? []) as Record<
    string,
    unknown
  >[];
const openForm = async () => {
  await fireEvent.press(screen.getAllByRole('button', { name: 'Add account' })[0]);
  await screen.findByLabelText('Type Current');
};

test('Add account: the fields follow the type, what is typed stays, and wealth counts it', async () => {
  const { store } = await withRecords(async () => undefined, <MoneyScreen onOpen={() => undefined} />);
  await openForm();
  expect(screen.queryByLabelText('Goal in Kč')).toBeNull();
  await type('Name', 'Rainy day');
  await fireEvent.press(screen.getByLabelText('Type Savings'));
  expect(screen.getByLabelText('Name').props.value).toBe('Rainy day');
  await fireEvent.press(screen.getByLabelText('Type Savings')); // a type is always chosen
  await type('Balance today in Kč', '180 000');
  await type('Monthly deposit in Kč', '5000');
  await type('Goal in Kč', '300000');
  expect(screen.getByText('Goal in about 2 years.')).toBeTruthy();
  await press('Add');
  const card = within(screen.getByTestId('money-accounts'));
  expect(await card.findByText('Rainy day')).toBeTruthy();
  expect(card.getByText('Savings, 60 % of the goal')).toBeTruthy();
  expect(within(screen.getByTestId('money-wealth')).getAllByText(/^180\s000\sKč$/).length).toBe(2);
  expect(await list(store, 'accounts')).toEqual([
    {
      id: expect.any(String),
      type: 'savings',
      name: 'Rainy day',
      bank: '',
      balance: 180000,
      monthly: 5000,
      goal: 300000,
      updated: '2026-12-22',
    },
  ]);
});

test('a loan is taken off the wealth, a child’s savings goes to the Children’s card', async () => {
  const { store } = await withRecords(async () => undefined, <MoneyScreen onOpen={() => undefined} />);
  await openForm();
  await fireEvent.press(screen.getByLabelText('Type Loan'));
  await type('Name', 'Mortgage');
  await type('Still owed today in Kč', '1250000');
  await press('Add');
  expect(await within(screen.getByTestId('money-accounts')).findByText('Mortgage')).toBeTruthy();
  expect(within(screen.getByTestId('money-wealth')).getAllByText(/^−1\s250\s000\sKč$/).length).toBe(2);
  await openForm();
  await fireEvent.press(screen.getByLabelText('Type Child’s savings'));
  await type('Child', 'Adam');
  await type('Balance today in Kč', '1000');
  await press('Add');
  expect(await within(screen.getByTestId('money-children')).findByText('Adam')).toBeTruthy();
  expect(await list(store, 'kids')).toEqual([expect.objectContaining({ child: 'Adam', balance: 1000 })]);
  expect(await list(store, 'accounts')).toHaveLength(1);
});

test('a missing name, or a balance that is not a number, is refused with words', async () => {
  await withRecords(async () => undefined, <MoneyScreen onOpen={() => undefined} />);
  await openForm();
  await press('Add');
  expect(screen.getByText('Name is missing.')).toBeTruthy();
  await type('Name', 'X');
  await type('Balance today in Kč', 'abc');
  await press('Add');
  expect(screen.getByText('Balance today in Kč is not a number.')).toBeTruthy();
});

async function seed(r: Records) {
  await r.create('money', 'money', 'accounts', {
    kind: 'accounts',
    accounts: [
      { id: 'a', type: 'current', name: 'Everyday', balance: 42350, updated: '2026-12-01' },
      { id: 'b', type: 'cash', name: 'Wallet', balance: 0, updated: '2026-12-01' },
    ],
  });
}

test('tapping an account types a new balance; Change account edits or deletes it', async () => {
  const { store } = await withRecords(seed, <MoneyScreen onOpen={() => undefined} />);
  await fireEvent.press(await screen.findByText('Wallet'));
  expect(screen.getByText(/^Was 0\sKč on 1 Dec\.$/)).toBeTruthy();
  await type('Balance today in Kč', '300');
  await press('Save');
  await waitFor(async () => expect((await list(store, 'accounts'))[1]).toMatchObject({ balance: 300, updated: '2026-12-22' }));
  await fireEvent.press(await screen.findByText('Everyday'));
  await press('Change account…');
  expect(screen.getByLabelText('Name').props.value).toBe('Everyday');
  await type('Bank (optional)', 'Fio');
  await press('Save');
  await waitFor(async () =>
    expect((await list(store, 'accounts'))[0]).toMatchObject({ bank: 'Fio', balance: 42350, updated: '2026-12-01' }),
  );
  await fireEvent.press(await screen.findByText('Everyday'));
  await press('Change account…');
  await press('Delete');
  await press('Delete for good');
  await waitFor(async () => expect((await list(store, 'accounts')).map((a) => a.name)).toEqual(['Wallet']));
});

test('a save that fails is told, and Try again writes it', async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  const { store } = await withRecords(
    seed,
    <>
      <MoneyScreen onOpen={() => undefined} />
      <NoticeHost />
    </>,
  );
  await fireEvent.press(await screen.findByText('Wallet'));
  await type('Balance today in Kč', '300');
  const put = jest.spyOn(store, 'put').mockRejectedValue(new Error('disk full'));
  await press('Save');
  expect(await screen.findByText('Account not saved')).toBeTruthy();
  put.mockRestore();
  await press('Try again');
  await waitFor(async () => expect((await list(store, 'accounts'))[1]).toMatchObject({ balance: 300 }));
});

test('a long list of accounts shows five, so one card does not make every tile high', async () => {
  await withRecords(
    async (r) => {
      await r.create('money', 'money', 'accounts', {
        kind: 'accounts',
        accounts: [1, 2, 3, 4, 5, 6, 7].map((n) => ({ id: `${n}`, type: 'cash', name: `Box ${n}`, balance: n })),
      });
    },
    <MoneyScreen onOpen={() => undefined} />,
  );
  expect(await screen.findByText('Box 5')).toBeTruthy();
  expect(screen.queryByText('Box 6')).toBeNull();
  await press('Show all 7');
  expect(screen.getByText('Box 7')).toBeTruthy();
  await press('Show fewer');
  expect(screen.queryByText('Box 6')).toBeNull();
});
