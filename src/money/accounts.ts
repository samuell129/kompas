// Accounts in Money (money/accounts.md): bank money, cash and loans. The balance is typed by hand (a
// payment doesn't say which account it belongs to) and keeps the day it was typed. Children's savings
// stay in their own file (money/kids.md).
import { kc, num, rowId, rowsOf, str, dateOf } from './moneyModel';

export const ACCOUNT_TYPES = {
  current: { label: 'Current', color: '#0A84FF', ios: 'creditcard', web: 'credit_card' },
  savings: { label: 'Savings', color: '#30A14E', ios: 'building.columns', web: 'savings' },
  cash: { label: 'Cash', color: '#AC8E68', ios: 'banknote', web: 'payments' },
  loan: { label: 'Loan', color: '#6E6E73', ios: 'arrow.down', web: 'arrow_downward' },
} as const;
export type AccountType = keyof typeof ACCOUNT_TYPES;

export interface BankAccount {
  id: string;
  type: AccountType;
  name: string;
  bank: string;
  /** In Kč; of a loan, what is still owed (never negative). */
  balance: number;
  /** A savings deposit or a loan payment. */
  monthly: number;
  goal: number;
  /** The day the balance was typed. */
  updated: string;
}

const isType = (v: unknown): v is AccountType => typeof v === 'string' && Object.hasOwn(ACCOUNT_TYPES, v);

export const toBankAccounts = (v: unknown): BankAccount[] =>
  rowsOf(v)
    .map((r) => {
      const type = isType(r.type) ? r.type : 'current';
      const balance = num(r.balance);
      return {
        id: str(r.id) || rowId(),
        type,
        name: str(r.name),
        bank: str(r.bank),
        balance: type === 'loan' ? Math.abs(balance) : balance,
        monthly: num(r.monthly),
        goal: num(r.goal),
        updated: dateOf(r.updated),
      };
    })
    .filter((a) => a.name);

/** What there is on accounts and in cash, and what is owed. */
export function accountTotals(list: BankAccount[]): { money: number; loans: number } {
  const sum = (rows: BankAccount[]) => rows.reduce((s, a) => s + a.balance, 0);
  return { money: sum(list.filter((a) => a.type !== 'loan')), loans: sum(list.filter((a) => a.type === 'loan')) };
}

/** How old a balance is; both days as YYYY-MM-DD. */
export function updatedAgo(updated: string, today: string): string {
  if (!updated) return '';
  const days = Math.round((Date.parse(today) - Date.parse(updated)) / 86_400_000);
  if (!Number.isFinite(days)) return '';
  return days <= 0 ? 'updated today' : days === 1 ? 'updated yesterday' : `updated ${days} days ago`;
}

/** How far a savings account is; rounded down, so 100 % is never said too early. */
const goalShare = (a: BankAccount) =>
  a.balance >= a.goal ? 'goal reached' : `${Math.max(0, Math.floor((a.balance / a.goal) * 100))} % of the goal`;

/** The line under an account's name. */
export function accountLine(a: BankAccount, today: string): string {
  const detail =
    a.type === 'loan' && a.monthly
      ? `${kc(a.monthly)} a month`
      : a.type === 'savings' && a.goal > 0
        ? goalShare(a)
        : updatedAgo(a.updated, today);
  return [ACCOUNT_TYPES[a.type].label, a.bank, detail].filter(Boolean).join(', ');
}
