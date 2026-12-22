// The forms for accounts (owner's draft A, docs/mockups/add-account.png): Add account with the type on
// top and the fields below following it, a new balance for one, and Change account.
import { useState } from 'react';
import { dayKey } from '../days/dates';
import { saveOrTell } from '../ui/notice';
import type { AccountType, BankAccount } from './accounts';
import { goalIn, kc, monthName, monthsToGoal, amount, rowId, typed, type Account } from './moneyModel';
import { FormSheet, type FormField } from './moneySheets';
import type { Money } from './useMoney';

type Values = Record<string, string>;
const CHILD = 'child';
const TYPES = [
  { value: 'current', label: 'Current' },
  { value: 'savings', label: 'Savings' },
  { value: 'cash', label: 'Cash' },
  { value: CHILD, label: 'Child’s savings' },
  { value: 'loan', label: 'Loan' },
];
const BALANCE = 'Balance today in Kč';
const opt = (n: number) => (n ? typed(n) : '');
const save = (id: string, job: () => Promise<unknown>) => void saveOrTell('Account not saved', job, { key: `account:${id}` });

function fieldsFor(type: string, types: typeof TYPES): FormField[] {
  const child = type === CHILD;
  const saving = child || type === 'savings';
  return [
    { key: 'type', label: 'Type', options: types, required: true },
    { key: 'name', label: child ? 'Child' : 'Name', placeholder: child ? 'Adam' : 'Everyday account', required: true },
    ...(type === 'cash' ? [] : [{ key: 'bank', label: child ? 'Account (optional)' : 'Bank (optional)' }]),
    { key: 'balance', label: type === 'loan' ? 'Still owed today in Kč' : BALANCE, number: true, required: true },
    ...(saving ? [{ key: 'monthly', label: 'Monthly deposit in Kč', number: true, half: true }] : []),
    ...(saving ? [{ key: 'goal', label: 'Goal in Kč', number: true, half: true }] : []),
    ...(type === 'loan' ? [{ key: 'monthly', label: 'Monthly payment in Kč', number: true }] : []),
  ];
}

/** What the form says about the values typed so far. */
function noteFor(v: Values): string | null {
  if (v.type === 'loan') return 'A loan is taken off Total wealth.';
  if (v.type !== 'savings' && v.type !== CHILD) return null;
  const [balance, monthly, goal] = [amount(v.balance), amount(v.monthly), amount(v.goal)];
  if (goal <= 0 || monthly <= 0) return null;
  const text = goalIn(monthsToGoal({ balance, monthly, goal }));
  return `${text[0].toUpperCase()}${text.slice(1)}.`;
}

/** Add an account, or with `account` change that one (its type stays among the accounts). */
export function AccountSheet({ money, account, onClose }: { money: Money; account?: BankAccount; onClose: () => void }) {
  const [id] = useState(() => account?.id ?? rowId());
  const types = account ? TYPES.filter((x) => x.value !== CHILD) : TYPES;
  return (
    <FormSheet
      title={account ? 'Change account' : 'Add account'}
      fields={(v) => fieldsFor(v.type, types)}
      note={noteFor}
      initial={
        account
          ? {
              type: account.type,
              name: account.name,
              bank: account.bank,
              balance: typed(account.balance),
              monthly: opt(account.monthly),
              goal: opt(account.goal),
            }
          : { type: 'current' }
      }
      saveLabel={account ? 'Save' : 'Add'}
      onSave={(v) => {
        const [monthly, goal] = [Math.abs(amount(v.monthly)), Math.abs(amount(v.goal))];
        if (v.type === CHILD) {
          const row: Account = { id, child: v.name, account: v.bank ?? '', balance: amount(v.balance), monthly, goal };
          save(id, () => money.putRow('kids', row));
        } else {
          const type = v.type as AccountType;
          const balance = type === 'loan' ? Math.abs(amount(v.balance)) : amount(v.balance);
          const updated = account && account.balance === balance ? account.updated : dayKey(new Date());
          const row: BankAccount = { id, type, name: v.name, bank: v.bank ?? '', balance, monthly, goal, updated };
          save(id, () => money.putRow('accounts', row));
        }
        onClose();
      }}
      onDelete={
        account
          ? () => {
              void saveOrTell('Account not deleted', () => money.removeRow('accounts', id), { key: `account:${id}` });
              onClose();
            }
          : undefined
      }
      onClose={onClose}
    />
  );
}

/** A tapped account: its balance today, or on to Change account. */
export function BalanceSheet({
  money,
  account,
  onChange,
  onClose,
}: {
  money: Money;
  account: BankAccount;
  onChange: () => void;
  onClose: () => void;
}) {
  const loan = account.type === 'loan';
  const on = account.updated ? ` on ${Number(account.updated.slice(8))} ${monthName(account.updated.slice(0, 7)).slice(0, 3)}` : '';
  return (
    <FormSheet
      title={account.name}
      fields={[{ key: 'balance', label: loan ? 'Still owed today in Kč' : BALANCE, number: true, required: true }]}
      initial={{ balance: typed(account.balance) }}
      note={() => `Was ${kc(account.balance, Number.isInteger(account.balance) ? 0 : 2)}${on}.`}
      more={{ label: 'Change account…', onPress: onChange }}
      onSave={(v) => {
        const balance = loan ? Math.abs(amount(v.balance)) : amount(v.balance);
        const updated = dayKey(new Date());
        save(account.id, () => money.editRow('accounts', account.id, (r) => ({ ...r, balance, updated })));
        onClose();
      }}
      onClose={onClose}
    />
  );
}
