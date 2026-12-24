// Money's lines: their names and the order Rearrange saves.
import { readCardLayout, type CardLayout } from '../ui/cardLayout';

export const MONEY_CARD_NAMES = {
  wealth: 'Total wealth',
  accounts: 'Accounts',
  cashflow: 'Cashflow',
  stocks: 'Stocks',
  crypto: 'Crypto',
  children: 'Children',
  budget: 'Budget',
  spending: 'Spending',
  planned: 'Planned expenses',
  transactions: 'Transactions',
  notes: 'Notes',
};
export type MoneyCardId = keyof typeof MONEY_CARD_NAMES;
export type MoneyLayout = CardLayout<MoneyCardId>;

const ALL = Object.keys(MONEY_CARD_NAMES) as MoneyCardId[];

export const DEFAULT_MONEY_LAYOUT: MoneyLayout = { order: ALL, hidden: [] };
export const readMoneyLayout = (v: unknown): MoneyLayout => readCardLayout(ALL, v);

/** The lines under the total wealth, and the month's; "wealth" and "spending" have no line of their own any more. */
export const WEALTH_LINES = ['accounts', 'stocks', 'crypto', 'children'] as const;
export const MONTH_LINES = ['cashflow', 'budget', 'planned', 'transactions', 'notes'] as const;
export type MoneyLine = (typeof WEALTH_LINES)[number] | (typeof MONTH_LINES)[number];
