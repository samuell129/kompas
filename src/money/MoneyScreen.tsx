// Money (spec 8.17, inventory 7, owner's draft stage8-money-hub.png): what is left to spend this month,
// total wealth, cashflow, stocks, crypto, children's savings, budget, spending, planned expenses, the
// newest payments and the money notes. Each card's › opens its own page. Kompas starts empty.
import type { Href } from 'expo-router';
import { Fragment, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Pressable } from '../ui/Pressable';
import { dayKey } from '../days/dates';
import { Hub } from '../collections/collectionsUi';
import { Empty, GodRow } from '../god/godUi';
import { Card } from '../ui/Card';
import { useSettings } from '../notes/NotesContext';
import { useSharedSettings } from '../settings/useSharedSettings';
import { EvenGrid } from '../ui/CardGrid';
import { moveCard, toggleHidden } from '../ui/cardLayout';
import { EditFrame, HiddenCard } from '../ui/EditFrame';
import { saveOrTell } from '../ui/notice';
import { MONEY_CARD_NAMES, moneyColumns, type MoneyCardId, type MoneyLayout } from './moneyLayout';
import { Button, Segmented } from '../ui/controls';
import { useNow } from '../ui/useNow';
import { useTheme } from '../ui/useTheme';
import {
  budgetTotal,
  categoryLabel,
  colorOf,
  flowOf,
  goalIn,
  kc,
  lastMonths,
  leftToSpend,
  monthName,
  monthOf,
  monthsToGoal,
  openPlanned,
  pct,
  positions,
  short,
  spendingByCategory,
  ticker,
  totals,
  valued,
  type Tx,
} from './moneyModel';
import { CsvImportSheet } from './moneySheets';
import {
  AccountIcon,
  CategoryPicker,
  CategoryPill,
  FlowBars,
  Initial,
  LegendRow,
  Progress,
  Ring,
  Signed,
  Ticker,
  moneyHref,
  type MoneyPage,
} from './moneyUi';
import { TradeSheet, PlannedTick } from './moneyForms';
import { accountLine, accountTotals, type BankAccount } from './accounts';
import { AccountSheet, BalanceSheet } from './accountForms';
import { useMoney } from './useMoney';
import { pricesAge, usePrices } from './usePrices';

const STOCK_COLORS = ['#0A84FF', '#1d4ed8', '#3a3a3c', '#5E5CE6', '#0f766e'];
const COIN_COLORS = ['#F7931A', '#627EEA', '#14F195', '#0033AD', '#8E8E93'];

/** The › on a card's title row: opens that card's page. */
function Open({ page, label, onOpen, text }: { page: MoneyPage; label: string; onOpen: (href: Href) => void; text?: string }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`Open ${label}`}
      onPress={() => onOpen(moneyHref(page))}
      hitSlop={8}
      style={styles.open}
    >
      {!!text && <Text style={[t.type.small, { color: t.mute }]}>{text}</Text>}
      <Text style={{ color: t.link, fontSize: 18 }}>›</Text>
    </Pressable>
  );
}

/** Accounts listed before Show all: one long card would make every tile as high. */
const ACCOUNTS_SHOWN = 5;

export function MoneyScreen({ onOpen }: { onOpen: (href: Href) => void }) {
  const t = useTheme();
  const money = useMoney();
  const today = dayKey(useNow(60_000));
  const month = monthOf(today);
  const [flowView, setFlowView] = useState<'month' | 'year'>('month');
  const [budgetView, setBudgetView] = useState<'month' | 'year'>('month');
  const [importing, setImporting] = useState(false);
  const [trade, setTrade] = useState<'stocks' | 'crypto' | null>(null);
  const [picking, setPicking] = useState<Tx | null>(null);
  const [editing, setEditing] = useState(false);
  const [account, setAccount] = useState<{ sheet: 'add' } | { sheet: 'balance' | 'change'; of: BankAccount } | null>(null);
  const [allAccounts, setAllAccounts] = useState(false);
  const { width } = useWindowDimensions();
  const { moneyLayout } = useSharedSettings();
  const settings = useSettings();
  const change = (fn: (l: MoneyLayout) => MoneyLayout) =>
    void saveOrTell('The order was not saved', () => settings.update((now) => ({ moneyLayout: fn(now.moneyLayout) })));

  const stockPos = positions(money.stocks);
  const coinPos = positions(money.crypto);
  const prices = usePrices(
    stockPos.filter((p) => p.qty > 0).map((p) => p.symbol),
    coinPos.filter((p) => p.qty > 0).map((p) => p.symbol),
  );
  const stocks = valued(stockPos, prices.stocks);
  const coins = valued(coinPos, prices.crypto);
  const st = totals(stocks, stockPos);
  const ct = totals(coins, coinPos);
  const kids = money.kids.reduce((s, a) => s + a.balance, 0);
  const accounts = accountTotals(money.accounts);
  const wealth = accounts.money + st.value + ct.value + kids - accounts.loans;
  const parts = [
    { label: 'Accounts', amount: accounts.money, color: '#0A84FF' },
    { label: 'Stocks', amount: st.value, color: '#5E5CE6' },
    { label: 'Crypto', amount: ct.value, color: '#FF9F0A' },
    { label: 'Children', amount: kids, color: '#30D158' },
  ];
  const gain = st.gain + ct.gain;
  const pricedCost = [...stocks, ...coins].filter((v) => v.quote).reduce((s, v) => s + v.cost, 0);

  const monthTxs = money.txs.filter((x) => monthOf(x.date) === month);
  const yearTxs = money.txs.filter((x) => x.date.startsWith(month.slice(0, 4)));
  const flow =
    flowView === 'month'
      ? flowOf(month, money.txs)
      : lastMonths(month)
          .map((m) => flowOf(m, money.txs))
          .reduce((a, f) => ({ month, income: a.income + f.income, expenses: a.expenses + f.expenses, saved: a.saved + f.saved }), {
            month,
            income: 0,
            expenses: 0,
            saved: 0,
          });
  const spending = spendingByCategory(monthTxs);
  const spent = spending.reduce((s, x) => s + x.spent, 0);
  const left = leftToSpend(money.budget, money.txs, money.planned, today);
  const bills = openPlanned(money.planned);
  const budgetSpent = spendingByCategory(budgetView === 'month' ? monthTxs : yearTxs);
  const empty =
    !money.txs.length &&
    !money.stocks.length &&
    !money.crypto.length &&
    !money.kids.length &&
    !money.accounts.length &&
    !money.budget.length;

  const sub = empty
    ? 'Add an account or import a bank statement to begin'
    : left === null
      ? `${kc(flowOf(month, money.txs).expenses)} spent in ${monthName(month)}`
      : left >= 0
        ? `${kc(left)} left to spend in ${monthName(month)} after planned bills`
        : `${kc(-left)} over the ${monthName(month)} budget, planned bills included`;

  const holding = (v: (typeof stocks)[number], i: number, crypto: boolean) => (
    <GodRow
      key={v.symbol}
      title={v.name}
      line={`${v.qty.toLocaleString('cs-CZ', { maximumFractionDigits: 6 })} × ${v.quote ? kc(v.quote.priceKc) : 'no price yet'}${v.quote ? `, ${pct(v.quote.change)}` : ''}`}
      left={<Ticker text={ticker(v.symbol, crypto)} color={(crypto ? COIN_COLORS : STOCK_COLORS)[i % 5]} />}
      right={
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={[t.type.small, { color: t.ink, fontWeight: '600' }]}>{kc(v.value)}</Text>
          {v.quote ? <Signed text={pct(v.gainPct)} n={v.gain} /> : null}
        </View>
      }
      onPress={() => onOpen(moneyHref(crypto ? 'crypto' : 'stocks'))}
    />
  );

  const cards: Record<MoneyCardId, ReactNode> = {
    wealth: (
      <Card title="Total wealth" testID="money-wealth" style={styles.tile} right={<Open page="stocks" label="Stocks" onOpen={onOpen} />}>
        {/* Phase 5: totals only once there is something to add up. */}
        {stocks.length || coins.length || money.kids.length || money.accounts.length ? (
          <>
            <Text style={{ color: t.ink, fontSize: 30, fontWeight: '700' }}>{kc(wealth)}</Text>
            {pricedCost > 0 && (
              <Text style={[t.type.small, { color: gain >= 0 ? t.gain : t.loss, fontWeight: '600' }]}>
                {`${gain >= 0 ? '▲' : '▼'} ${kc(Math.abs(gain))}, ${pct((gain / pricedCost) * 100)} on investments`}
              </Text>
            )}
            <Text style={[t.type.small, { color: t.mute }]}>{pricesAge(prices.at)}</Text>
            {parts.some((p) => p.amount > 0) && (
              <View style={[styles.split, { marginVertical: 8 }]}>
                {parts.map((p) => p.amount > 0 && <View key={p.label} style={{ flex: p.amount, backgroundColor: p.color }} />)}
              </View>
            )}
            {parts.map((p) => (
              <LegendRow key={p.label} color={p.color} label={p.label} right={kc(p.amount)} />
            ))}
            {accounts.loans > 0 && <LegendRow color="#6E6E73" label="Loans" right={kc(-accounts.loans)} />}
          </>
        ) : (
          <Empty text="Nothing to add up yet: add an account or a trade." />
        )}
      </Card>
    ),
    accounts: (
      <Card
        title="Accounts"
        testID="money-accounts"
        style={styles.tile}
        right={money.accounts.length ? <Text style={[t.type.small, { color: t.mute }]}>{kc(accounts.money)}</Text> : undefined}
      >
        {money.accounts.length ? (
          (allAccounts ? money.accounts : money.accounts.slice(0, ACCOUNTS_SHOWN)).map((a) => (
            <GodRow
              key={a.id}
              title={a.name}
              line={accountLine(a, today)}
              left={<AccountIcon type={a.type} />}
              right={
                <Text style={[t.type.small, { color: a.balance < 0 ? t.loss : t.ink, fontWeight: '600' }]}>
                  {kc(a.type === 'loan' && a.balance ? -a.balance : a.balance)}
                </Text>
              }
              onPress={() => setAccount({ sheet: 'balance', of: a })}
            />
          ))
        ) : (
          <>
            <Empty text="No accounts yet." />
            <View style={styles.row}>
              <Button label="Add account" variant="secondary" onPress={() => setAccount({ sheet: 'add' })} />
            </View>
          </>
        )}
        {money.accounts.length > ACCOUNTS_SHOWN && (
          <View style={styles.row}>
            <Button
              label={allAccounts ? 'Show fewer' : `Show all ${money.accounts.length}`}
              variant="secondary"
              onPress={() => setAllAccounts(!allAccounts)}
            />
          </View>
        )}
      </Card>
    ),
    cashflow: (
      <Card
        title="Cashflow"
        testID="money-cashflow"
        style={styles.tile}
        right={<Open page="transactions" label="Transactions" onOpen={onOpen} />}
      >
        {money.txs.length ? (
          <>
            <Segmented
              size="small"
              accessibilityLabel="Cashflow period"
              options={[
                { value: 'month', label: 'This month' },
                { value: 'year', label: '12 months' },
              ]}
              value={flowView}
              onChange={setFlowView}
            />
            <View style={[styles.kpis, { marginTop: 8 }]}>
              <Kpi n={kc(flow.income)} label="Income" />
              <Kpi n={kc(flow.expenses)} label="Expenses" />
              <Kpi n={`${flow.saved > 0 ? '+' : ''}${kc(flow.saved)}`} label="Saved" color={flow.saved >= 0 ? t.gain : t.loss} />
            </View>
            <FlowBars flows={lastMonths(month).map((m) => flowOf(m, money.txs))} />
          </>
        ) : (
          <Empty text="No payments yet: import a bank statement." />
        )}
      </Card>
    ),
    stocks: (
      <Card
        title="Stocks"
        testID="money-stocks"
        style={styles.tile}
        right={<Open page="stocks" label="Stocks" onOpen={onOpen} text={st.value ? kc(st.value) : undefined} />}
      >
        {stocks.length ? stocks.slice(0, 3).map((v, i) => holding(v, i, false)) : <Empty text="No stocks yet." />}
        {stocks.length > 3 && <Text style={[t.type.small, { color: t.mute }]}>{`+ ${stocks.length - 3} more`}</Text>}
        <View style={styles.row}>
          <Button label="Add trade" variant="secondary" onPress={() => setTrade('stocks')} />
        </View>
      </Card>
    ),
    crypto: (
      <Card
        title="Crypto"
        testID="money-crypto"
        style={styles.tile}
        right={<Open page="crypto" label="Crypto" onOpen={onOpen} text={ct.value ? kc(ct.value) : undefined} />}
      >
        {coins.length ? coins.slice(0, 3).map((v, i) => holding(v, i, true)) : <Empty text="No coins yet." />}
        {coins.length > 3 && <Text style={[t.type.small, { color: t.mute }]}>{`+ ${coins.length - 3} more`}</Text>}
        <View style={styles.row}>
          <Button label="Add trade" variant="secondary" onPress={() => setTrade('crypto')} />
        </View>
      </Card>
    ),
    children: (
      <Card
        title="Children’s savings"
        testID="money-children"
        style={styles.tile}
        right={<Open page="children" label="Children" onOpen={onOpen} text={kids ? kc(kids) : undefined} />}
      >
        {money.kids.length ? (
          money.kids.map((a, i) => {
            const m = monthsToGoal(a);
            return (
              <GodRow
                key={a.id}
                title={a.child}
                line={`${a.account || 'Savings'}${a.monthly ? `, ${kc(a.monthly)} a month` : ''}`}
                left={<Initial text={a.child} color={['#30D158', '#0A84FF', '#FF375F', '#FF9F0A'][i % 4]} />}
                right={
                  <View style={{ alignItems: 'flex-end', maxWidth: 150 }}>
                    <Text style={[t.type.small, { color: t.ink, fontWeight: '600' }]}>{kc(a.balance)}</Text>
                    {!!a.goal && (
                      <Text style={[t.type.small, { color: t.mute }]}>{`${Math.round((a.balance / a.goal) * 100)} %, ${goalIn(m)}`}</Text>
                    )}
                  </View>
                }
                onPress={() => onOpen(moneyHref('children'))}
              />
            );
          })
        ) : (
          <Empty text="No savings accounts yet." />
        )}
      </Card>
    ),
    budget: (
      <Card
        title="Budget"
        testID="money-budget"
        style={styles.tile}
        right={<Open page="budget" label="Budget" onOpen={onOpen} text={monthName(month)} />}
      >
        <Segmented
          size="small"
          accessibilityLabel="Budget period"
          options={[
            { value: 'month', label: 'Month' },
            { value: 'year', label: 'Year' },
          ]}
          value={budgetView}
          onChange={setBudgetView}
        />
        {money.budget.length ? (
          <>
            <Text style={[t.type.small, { color: t.ink, marginTop: 8 }]}>
              {`${kc(budgetSpent.filter((s) => money.budget.some((l) => l.category === s.category)).reduce((s, x) => s + x.spent, 0))} of ${kc(budgetTotal(money.budget, budgetView === 'year'))}`}
            </Text>
            {money.budget.slice(0, 6).map((l) => {
              const used = budgetSpent.find((s) => s.category === l.category)?.spent ?? 0;
              const limit = budgetView === 'year' ? l.yearly : l.monthly;
              return (
                <View key={l.id} style={styles.budgetRow}>
                  <View style={{ width: 92 }}>
                    <LegendRow color={colorOf(l.category)} label={categoryLabel(l.category)} />
                  </View>
                  <Progress value={used} max={limit} color={colorOf(l.category)} />
                  <Text
                    style={[t.type.small, { color: used > limit ? t.loss : t.mute, width: 84, textAlign: 'right' }]}
                  >{`${short(used)} / ${short(limit)}`}</Text>
                </View>
              );
            })}
          </>
        ) : (
          <Empty text="No budget yet: set a limit per category." />
        )}
      </Card>
    ),
    spending: (
      <Card
        title="Spending"
        testID="money-spending"
        style={styles.tile}
        right={<Open page="rules" label="Rules" onOpen={onOpen} text="Rules" />}
      >
        {spending.length ? (
          <View style={styles.spending}>
            <Ring slices={spending.map((s) => ({ value: s.spent, color: colorOf(s.category) }))} center={short(spent)} sub="spent" />
            <View style={{ flex: 1, minWidth: 120 }}>
              {spending.slice(0, 6).map((s) => (
                <LegendRow
                  key={s.category}
                  color={colorOf(s.category)}
                  label={categoryLabel(s.category)}
                  right={`${Math.round((s.spent / spent) * 100)} %`}
                />
              ))}
            </View>
          </View>
        ) : (
          <Empty text={`Nothing spent in ${monthName(month)} yet.`} />
        )}
      </Card>
    ),
    planned: (
      <Card
        title="Planned expenses"
        testID="money-planned"
        style={styles.tile}
        right={
          <Open
            page="planned"
            label="Planned"
            onOpen={onOpen}
            text={bills.length ? kc(bills.reduce((s, p) => s + p.amount, 0)) : undefined}
          />
        }
      >
        {bills.length ? (
          bills.slice(0, 5).map((p) => (
            <GodRow
              key={p.id}
              title={p.item}
              line={[
                p.date ? `${Number(p.date.slice(8))} ${monthName(p.date.slice(0, 7)).slice(0, 3)}` : '',
                p.date && p.date < today ? 'overdue' : '',
                categoryLabel(p.category),
              ]
                .filter(Boolean)
                .join(', ')}
              left={
                <PlannedTick
                  item={p}
                  onTick={() =>
                    void saveOrTell('Planned expense not saved', () => money.editRow('planned', p.id, (r) => ({ ...r, paid: true })), {
                      key: `money:${p.id}`,
                    })
                  }
                />
              }
              right={<Text style={[t.type.small, { color: p.date && p.date < today ? t.loss : t.ink }]}>{kc(p.amount)}</Text>}
              onPress={() => onOpen(moneyHref('planned'))}
            />
          ))
        ) : (
          <Empty text="No bills planned." />
        )}
      </Card>
    ),
    transactions: (
      <Card
        title="Transactions"
        testID="money-transactions"
        style={styles.tile}
        right={
          <Open page="transactions" label="Transactions" onOpen={onOpen} text={money.txs.length ? `All ${money.txs.length}` : undefined} />
        }
      >
        {money.txs.length ? (
          money.txs.slice(0, 6).map((x) => (
            <GodRow
              key={x.id}
              title={x.payee || x.note || '–'}
              line={`${Number(x.date.slice(8))} ${monthName(x.date.slice(0, 7)).slice(0, 3)}`}
              left={<Initial text={x.payee || x.note} color={colorOf(x.category)} />}
              right={
                <View style={styles.txRight}>
                  <CategoryPill category={x.category} onPress={() => setPicking(x)} />
                  <Text
                    style={[t.type.small, { color: x.amount > 0 ? t.gain : t.ink, fontWeight: '600', minWidth: 96, textAlign: 'right' }]}
                  >
                    {`${x.amount > 0 ? '+' : ''}${kc(x.amount, 2)}`}
                  </Text>
                </View>
              }
              onPress={() => onOpen(moneyHref('transactions'))}
            />
          ))
        ) : (
          <Empty text="No payments yet." />
        )}
      </Card>
    ),
    notes: (
      <Card title="Notes" testID="money-notes" style={styles.tile}>
        {money.notes.length ? (
          money.notes
            .slice(0, 6)
            .map((n) => (
              <GodRow key={n.localId} title={n.title} line={n.updated.slice(0, 10)} onPress={() => onOpen(`/note/${n.localId}` as Href)} />
            ))
        ) : (
          <Empty text="No money notes yet." />
        )}
      </Card>
    ),
  };
  const columns = moneyColumns(width);
  const shown = moneyLayout.order.filter((id) => !moneyLayout.hidden.includes(id));

  return (
    <Hub
      picture="MONEY.webp"
      title="Money"
      sub={sub}
      action={{ label: 'Import bank CSV', onPress: () => setImporting(true) }}
      links={[
        { label: 'Add account', onPress: () => setAccount({ sheet: 'add' }) },
        { label: prices.status === 'loading' ? 'Updating…' : 'Update prices', onPress: () => void prices.refresh() },
        { label: editing ? 'Done' : 'Rearrange', onPress: () => setEditing(!editing) },
        {
          label: 'New note',
          onPress: () =>
            void saveOrTell('Note not saved', async () => onOpen(`/note/${await money.newNote()}` as Href), { key: 'money:note' }),
        },
      ]}
    >
      {(stocks.length > 0 || coins.length > 0) && (prices.status === 'no-helper' || prices.status === 'error') ? (
        <Text accessibilityRole="alert" style={[t.type.small, { color: t.mute }]}>
          {prices.status === 'error'
            ? 'Prices could not be updated (offline, or the helper has no prices yet). The last prices stay.'
            : 'Prices need the helper; it is not set up on this device.'}
        </Text>
      ) : null}
      <EvenGrid columns={columns}>
        {shown.map((id) =>
          editing ? (
            <EditFrame
              key={id}
              name={MONEY_CARD_NAMES[id]}
              fill
              vertical={columns === 1}
              onMove={(by) => change((l) => moveCard(l, id, by))}
              onHide={() => change((l) => toggleHidden(l, id))}
            >
              {cards[id]}
            </EditFrame>
          ) : (
            <Fragment key={id}>{cards[id]}</Fragment>
          ),
        )}
      </EvenGrid>
      {editing &&
        moneyLayout.hidden.map((id) => (
          <HiddenCard key={id} name={MONEY_CARD_NAMES[id]} onShow={() => change((l) => toggleHidden(l, id))} />
        ))}

      {account?.sheet === 'add' && <AccountSheet money={money} onClose={() => setAccount(null)} />}
      {account?.sheet === 'balance' && (
        <BalanceSheet
          money={money}
          account={account.of}
          onChange={() => setAccount({ sheet: 'change', of: account.of })}
          onClose={() => setAccount(null)}
        />
      )}
      {account?.sheet === 'change' && <AccountSheet money={money} account={account.of} onClose={() => setAccount(null)} />}
      {importing && <CsvImportSheet rules={money.rules} onImport={money.importTxs} onClose={() => setImporting(false)} />}
      {trade && <TradeSheet kind={trade} money={money} onClose={() => setTrade(null)} />}
      {picking && (
        <CategoryPicker
          title={`Category of ${picking.payee || picking.note || 'this payment'}`}
          value={picking.category}
          onPick={(c) => {
            const tx = picking;
            void saveOrTell('Category not saved', () => money.setCategory(tx, c), { key: `money:${tx.id}` });
            setPicking(null);
          }}
          onClose={() => setPicking(null)}
        />
      )}
    </Hub>
  );
}

export function Kpi({ n, label, color }: { n: string; label: string; color?: string }) {
  const t = useTheme();
  return (
    <View style={[styles.kpi, { backgroundColor: t.glass2 }]} accessible accessibilityLabel={`${label} ${n}`}>
      <Text numberOfLines={1} adjustsFontSizeToFit style={{ color: color ?? t.ink, fontSize: 19, fontWeight: '700' }}>
        {n}
      </Text>
      <Text style={[t.type.small, { color: t.mute }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { flexGrow: 1 },
  open: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 28, minWidth: 24, justifyContent: 'flex-end' },
  split: { flexDirection: 'row', height: 8, borderRadius: 4, overflow: 'hidden' },
  kpis: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  kpi: { flexBasis: 140, flexGrow: 1, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 8 },
  row: { flexDirection: 'row', marginTop: 8 },
  budgetRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 2 },
  spending: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 14 },
  txRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
