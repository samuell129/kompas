// Money's cards: their names, the order Rearrange saves, and their widths on a wide screen.
import { readCardLayout, type CardLayout } from '../ui/cardLayout';
import type { SpanSize } from '../ui/CardGrid';

export const MONEY_CARD_NAMES = {
  wealth: 'Total wealth',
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
const WIDE = new Set<MoneyCardId>(['cashflow', 'transactions']);

export const DEFAULT_MONEY_LAYOUT: MoneyLayout = { order: ALL, hidden: [] };
export const readMoneyLayout = (v: unknown): MoneyLayout => readCardLayout(ALL, v);

/** Each card's width in twelfths: its own, or more when its row would end early (no holes). */
export function moneySpans(ids: MoneyCardId[]): { id: MoneyCardId; span: SpanSize }[] {
  const rows: { id: MoneyCardId; span: number }[][] = [];
  let used = 12;
  for (const id of ids) {
    const span = WIDE.has(id) ? 8 : 4;
    if (used + span > 12) {
      rows.push([]);
      used = 0;
    }
    rows[rows.length - 1].push({ id, span });
    used += span;
  }
  // A row that ends early holds one card, or two narrow ones.
  return rows.flatMap((row) => {
    const full = row.reduce((s, x) => s + x.span, 0) === 12;
    return row.map((x) => ({ id: x.id, span: (full ? x.span : 12 / row.length) as SpanSize }));
  });
}
