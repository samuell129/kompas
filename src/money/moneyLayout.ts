// Money's cards: their names and the order Rearrange saves. On a wide screen all of them
// have the same size (owner, 22 Dec).
import { readCardLayout, type CardLayout } from '../ui/cardLayout';
import { SIDEBAR_MIN_WIDTH, THREE_COLUMNS } from '../ui/GlassTabBar';

export const MONEY_CARD_NAMES = {
  wealth: 'Total wealth',
  accounts: 'Accounts',
  cashflow: 'Cashflow',
  stocks: 'Stocks',
  crypto: 'Crypto',
  children: 'Children’s savings',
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

/** Tiles in a row for a window this wide: three as on Home, then two, one on the phone. */
export const moneyColumns = (windowWidth: number): number => (windowWidth >= THREE_COLUMNS ? 3 : windowWidth >= SIDEBAR_MIN_WIDTH ? 2 : 1);
