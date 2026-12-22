// The Money forms (Stage 8): add or change a trade, a planned bill, a budget line, a child's account,
// a rule or a payment typed by hand. Each one saves into its own data file through useMoney.
import { StyleSheet, View } from 'react-native';
import { Pressable } from '../ui/Pressable';
import { dayKey, isRealDate } from '../days/dates';
import { formatRepeat, parseRepeat, repeatFor } from '../days/repeat';
import { nextLabel } from '../tasks/tickTask';
import {
  amount,
  CATEGORIES,
  categoryLabel,
  EXPENSE_CATEGORIES,
  categorize,
  fnv,
  held,
  num,
  rowId,
  typed,
  type Account,
  type BudgetLine,
  type Planned,
  type Rule,
  type Trade,
  type Tx,
} from './moneyModel';
import { FormField, FormSheet } from './moneySheets';
import { offerUndo, saveOrTell } from '../ui/notice';
import { useTheme } from '../ui/useTheme';
import type { Money } from './useMoney';

const opts = (list: readonly string[]) => list.map((c) => ({ value: c, label: categoryLabel(c) }));
const str = (n: number | undefined) => (n ? typed(n) : '');
type ListKind = 'stocks' | 'crypto' | 'planned' | 'budget' | 'kids';

/** Saves or deletes one row; a failure is told with Try again, as everywhere else. */
const put = (money: Money, kind: ListKind, what: string, row: { id: string }) =>
  void saveOrTell(`${what} not saved`, () => money.putRow(kind, row), { key: `money:${row.id}` });
const remove = (money: Money, kind: ListKind, what: string, id: string) =>
  void saveOrTell(`${what} not deleted`, () => money.removeRow(kind, id), { key: `money:${id}` });

/** Buy or sell one stock (Yahoo symbol) or coin (CoinGecko id). A date left empty = an opening balance. */
export function TradeSheet({
  kind,
  money,
  trade,
  onClose,
}: {
  kind: 'stocks' | 'crypto';
  money: Money;
  trade?: Trade;
  onClose: () => void;
}) {
  const crypto = kind === 'crypto';
  const list = crypto ? money.crypto : money.stocks;
  const fields: FormField[] = [
    {
      key: 'side',
      label: 'Buy or sell',
      options: [
        { value: 'buy', label: 'Buy' },
        { value: 'sell', label: 'Sell' },
      ],
      required: true,
    },
    {
      key: 'symbol',
      label: crypto ? 'Coin (CoinGecko id)' : 'Symbol (as on Yahoo Finance)',
      placeholder: crypto ? 'bitcoin' : 'VWCE.DE, CEZ.PR, AAPL',
      required: true,
    },
    { key: 'name', label: 'Name (optional)', placeholder: crypto ? 'Bitcoin' : 'Vanguard FTSE All-World' },
    { key: 'qty', label: crypto ? 'Amount of coins' : 'Pieces', number: true, exact: true, required: true },
    { key: 'total', label: 'Total in Kč, fees included', number: true, required: true },
    { key: 'date', label: 'Date (empty for what you already held)', placeholder: '2026-12-17', date: true },
  ];
  const initial: Record<string, string> = trade
    ? { side: trade.side, symbol: trade.symbol, name: trade.name, qty: str(trade.qty), total: str(trade.total), date: trade.date }
    : { side: 'buy', date: dayKey(new Date()) };
  const toRow = (v: Record<string, string>, id: string): Trade => ({
    id,
    date: v.date,
    side: v.side === 'sell' ? 'sell' : 'buy',
    symbol: crypto ? v.symbol.toLowerCase() : v.symbol.toUpperCase(),
    name: v.name,
    qty: Math.abs(num(v.qty)),
    total: Math.abs(amount(v.total)),
    note: trade?.note ?? '',
  });
  const others = list.filter((x) => x.id !== trade?.id);
  return (
    <FormSheet
      title={trade ? 'Change trade' : crypto ? 'Add crypto trade' : 'Add trade'}
      fields={fields}
      initial={initial}
      saveLabel={trade ? 'Save' : 'Add'}
      check={(v) => {
        if (num(v.qty) <= 0) return 'The amount must be more than 0.';
        if (v.side === 'sell') {
          const row = toRow(v, 'x');
          const have = held(
            others.filter((x) => (x.date || '') <= (row.date || '9999')),
            row.symbol,
          );
          if (row.qty > have + 1e-9)
            return `You hold only ${have.toLocaleString('cs-CZ', { maximumFractionDigits: 8 })} of ${row.symbol} then.`;
        }
        return null;
      }}
      onSave={(v) => {
        put(money, kind, 'Trade', toRow(v, trade?.id ?? rowId()));
        onClose();
      }}
      onDelete={
        trade
          ? () => {
              remove(money, kind, 'Trade', trade.id);
              onClose();
            }
          : undefined
      }
      onClose={onClose}
    />
  );
}

const REPEATS = [
  { value: '', label: 'Never' },
  { value: '1 month', label: 'Every month' },
  { value: '3 month', label: 'Every 3 months' },
  { value: '1 year', label: 'Every year' },
] as const;
const plain = (repeat?: string) => repeat?.split(' ').slice(0, 2).join(' ') ?? '';

/** The rule as saved: kept while its date and kind are the same, so a 31st survives a change of the amount. */
function ruleOf(choice: string, date: string, item?: Planned): string {
  const r = parseRepeat(choice);
  if (!r) return '';
  return item?.repeat && item.date === date && plain(item.repeat) === choice ? item.repeat : formatRepeat(repeatFor(r.unit, r.every, date));
}

export function PlannedSheet({ money, item, onClose }: { money: Money; item?: Planned; onClose: () => void }) {
  return (
    <FormSheet
      title={item ? 'Change planned expense' : 'Add planned expense'}
      fields={[
        { key: 'item', label: 'What', placeholder: 'Car insurance', required: true },
        { key: 'amount', label: 'Amount in Kč', number: true, required: true },
        { key: 'date', label: 'Due (optional)', placeholder: '2026-12-20', date: true },
        { key: 'category', label: 'Category', options: opts(EXPENSE_CATEGORIES) },
        { key: 'repeat', label: 'Repeats', options: REPEATS },
      ]}
      initial={
        item
          ? { item: item.item, amount: str(item.amount), date: item.date, category: item.category, repeat: plain(item.repeat) }
          : { repeat: '' }
      }
      check={(v) => (v.repeat && !isRealDate(v.date) ? 'A regular payment needs the date it is next due.' : null)}
      saveLabel={item ? 'Save' : 'Add'}
      onSave={(v) => {
        const repeat = ruleOf(v.repeat, v.date, item);
        const row: Planned = {
          id: item?.id ?? rowId(),
          item: v.item,
          amount: Math.abs(amount(v.amount)),
          date: v.date,
          category: v.category,
          paid: item?.paid ?? false,
          ...(repeat || item?.repeat ? { repeat } : {}),
        };
        put(money, 'planned', 'Planned expense', row);
        onClose();
      }}
      onDelete={
        item
          ? () => {
              remove(money, 'planned', 'Planned expense', item.id);
              onClose();
            }
          : undefined
      }
      onClose={onClose}
    />
  );
}

export function BudgetSheet({ money, line, onClose }: { money: Money; line?: BudgetLine; onClose: () => void }) {
  const others = money.budget.filter((l) => l.id !== line?.id);
  const free = EXPENSE_CATEGORIES.filter((c) => c === line?.category || !others.some((l) => l.category === c));
  return (
    <FormSheet
      title={line ? `Budget for ${categoryLabel(line.category)}` : 'Add budget line'}
      fields={[
        { key: 'category', label: 'Category', options: opts(free), required: true },
        { key: 'monthly', label: 'Limit a month in Kč', number: true, required: true },
        { key: 'yearly', label: 'Limit a year in Kč (empty = 12 × the month)', number: true },
      ]}
      initial={
        line
          ? { category: line.category, monthly: str(line.monthly), yearly: line.yearly !== 12 * line.monthly ? str(line.yearly) : '' }
          : {}
      }
      saveLabel={line ? 'Save' : 'Add'}
      onSave={(v) => {
        const monthly = Math.abs(amount(v.monthly));
        const row: BudgetLine = {
          id: line?.id ?? rowId(),
          category: v.category,
          monthly,
          yearly: v.yearly ? Math.abs(amount(v.yearly)) : 12 * monthly,
        };
        put(money, 'budget', 'Budget line', row);
        onClose();
      }}
      onDelete={
        line
          ? () => {
              remove(money, 'budget', 'Budget line', line.id);
              onClose();
            }
          : undefined
      }
      onClose={onClose}
    />
  );
}

export function ChildSheet({ money, account, onClose }: { money: Money; account?: Account; onClose: () => void }) {
  return (
    <FormSheet
      title={account ? `${account.child}’s savings` : 'Add savings account'}
      fields={[
        { key: 'child', label: 'Child', placeholder: 'Adam', required: true },
        { key: 'account', label: 'Account', placeholder: 'Building savings' },
        { key: 'balance', label: 'Balance today in Kč', number: true, required: true },
        { key: 'monthly', label: 'Monthly deposit in Kč', number: true },
        { key: 'goal', label: 'Goal in Kč', number: true },
      ]}
      initial={
        account
          ? {
              child: account.child,
              account: account.account,
              balance: typed(account.balance),
              monthly: str(account.monthly),
              goal: str(account.goal),
            }
          : {}
      }
      saveLabel={account ? 'Save' : 'Add'}
      onSave={(v) => {
        const row: Account = {
          id: account?.id ?? rowId(),
          child: v.child,
          account: v.account,
          balance: amount(v.balance),
          monthly: amount(v.monthly),
          goal: amount(v.goal),
        };
        put(money, 'kids', 'Savings account', row);
        onClose();
      }}
      onDelete={
        account
          ? () => {
              remove(money, 'kids', 'Savings account', account.id);
              onClose();
            }
          : undefined
      }
      onClose={onClose}
    />
  );
}

/** A rule: words (comma-separated) found in a payee or message give the category. */
export function RuleSheet({ money, rule, onClose }: { money: Money; rule?: Rule; onClose: () => void }) {
  return (
    <FormSheet
      title={rule ? 'Change rule' : 'Add rule'}
      fields={[
        { key: 'match', label: 'Words in the payee or message, comma-separated', placeholder: 'albert, lidl', required: true },
        { key: 'category', label: 'Category', options: opts(EXPENSE_CATEGORIES), required: true },
      ]}
      initial={rule ? { match: rule.match, category: rule.category } : {}}
      saveLabel={rule ? 'Save' : 'Add'}
      onSave={(v) => {
        const row: Rule = { id: rule?.id ?? rowId(), match: v.match.toLowerCase(), category: v.category };
        void saveOrTell('Rule not saved', () => money.putRule(row), { key: `money:${row.id}` });
        onClose();
      }}
      onDelete={
        rule
          ? () => {
              void saveOrTell('Rule not deleted', () => money.removeRule(rule.id), { key: `money:${rule.id}` });
              onClose();
            }
          : undefined
      }
      onClose={onClose}
    />
  );
}

/** A payment typed by hand (cash): spending is negative, income positive. */
export function PaymentSheet({ money, onClose }: { money: Money; onClose: () => void }) {
  return (
    <FormSheet
      title="Add payment"
      fields={[
        { key: 'date', label: 'Date', date: true, required: true },
        { key: 'payee', label: 'Payee', placeholder: 'Trh', required: true },
        { key: 'amount', label: 'Amount in Kč (minus for spending)', placeholder: '-250', number: true, required: true },
        { key: 'category', label: 'Category (empty = by the rules)', options: opts(CATEGORIES) },
      ]}
      initial={{ date: dayKey(new Date()) }}
      saveLabel="Add"
      check={(v) => (amount(v.amount) === 0 ? 'The amount cannot be 0.' : null)}
      onSave={(v) => {
        const paid = amount(v.amount);
        const tx: Tx = {
          id: fnv(`hand|${v.date}|${paid}|${v.payee}|${Date.now()}`),
          date: v.date,
          amount: paid,
          payee: v.payee,
          note: '',
          category: v.category || categorize(v.payee, '', paid, money.rules),
          ...(v.category ? { hand: true as const } : {}),
        };
        void saveOrTell('Payment not saved', () => money.importTxs([tx]), { key: `money:${tx.id}` });
        onClose();
      }}
      onClose={onClose}
    />
  );
}

/** Ticks a planned expense. A regular one says when the next is due, with Undo. */
export function payOrTell(money: Money, item: Planned, now: Date = new Date()): void {
  const save = (paid: boolean) =>
    saveOrTell(
      'Planned expense not saved',
      async () => {
        const next = await money.payRow(item.id, paid);
        if (paid && next) offerUndo(`Paid. Next one: ${nextLabel(next, now)}`, () => void save(false));
      },
      { key: `money:${item.id}` },
    );
  void save(!item.paid);
}

/** The round tick of a planned bill: marks it paid. */
export function PlannedTick({ item, onTick }: { item: Planned; onTick: () => void }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: item.paid }}
      accessibilityLabel={`Paid: ${item.item}`}
      onPress={onTick}
      hitSlop={8}
    >
      <View style={[styles.tick, { borderColor: t.success, backgroundColor: item.paid ? t.success : 'transparent' }]}>
        {item.paid ? <View style={[styles.tickDot, { backgroundColor: t.onFill }]} /> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tick: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  tickDot: { width: 8, height: 8, borderRadius: 4 },
});
