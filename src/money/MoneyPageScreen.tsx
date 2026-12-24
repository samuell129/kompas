// The Money pages (Stage 8; Apple redesign, 24 Dec 2026), one per line of Money: Cashflow, Accounts, Transactions (month,
// search, category filter, figures, spending ring, payees, 12 months), Budget, Planned, Stocks and Crypto (holdings and
// trades), Children (goals), Notes and Rules. On a page of their own, pills lead between them.
import { PageHeader } from '../ui/PageHeader';
import type { Href } from 'expo-router';
import { Fragment, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { dayKey } from '../days/dates';
import { Empty, GodRow } from '../god/godUi';
import { Card } from '../ui/Card';
import { CardGrid, Span } from '../ui/CardGrid';
import { Button, Chip, Segmented, TextField } from '../ui/controls';
import { PAGE_MAX } from '../ui/pageWidth';
import { GlassCard } from '../ui/glass';
import { Lines, NavRow, RowGroup } from '../ui/Rows';
import { TextButton } from '../ui/SectionTitle';
import { useNow } from '../ui/useNow';
import { useTheme } from '../ui/useTheme';
import { useWindowSize } from '../ui/useWindowSize';
import {
  budgetTotal,
  categoryLabel,
  colorOf,
  flowOf,
  goalIn,
  goalMonth,
  kc,
  leftToSpend,
  monthName,
  monthOf,
  monthsToGoal,
  openPlanned,
  pct,
  plannedGroup,
  dueIn,
  nextMonth,
  regularLabel,
  regularMonthly,
  positions,
  projection,
  short,
  sortChanges,
  spendingByCategory,
  type CategoryChange,
  ticker,
  topPayees,
  totals,
  tradeOrder,
  valued,
  type Account,
  type BudgetLine,
  type Planned,
  type PlannedGroup,
  type Rule,
  type Trade,
  type Tx,
} from './moneyModel';
import { BudgetSheet, ChildSheet, PaymentSheet, PlannedSheet, PlannedTick, payOrTell, RuleSheet, TradeSheet } from './moneyForms';
import { CsvImportSheet } from './moneySheets';
import { accountLine, type BankAccount } from './accounts';
import { AccountSheet, BalanceSheet } from './accountForms';
import { Cashflow, SpendingRing, TwelveMonths } from './charts';
import {
  AccountIcon,
  CategoryPicker,
  Kpi,
  Initial,
  LegendRow,
  MoneyPills,
  MONEY_PAGES,
  Progress,
  Signed,
  TableRow,
  Ticker,
  TxRight,
  moneyHref,
  type MoneyPage,
} from './moneyUi';
import { offerUndo, saveOrTell } from '../ui/notice';
import { useMoney, type Money } from './useMoney';
import { pricesAge, usePrices } from './usePrices';
import { PageScroll } from '../ui/PageScroll';
import { usePaper } from '../ui/paper';

const dm = (date: string) => (date ? `${Number(date.slice(8))} ${monthName(date.slice(0, 7)).slice(0, 3)}` : '–');

export function MoneyPageScreen({
  page,
  onOpen,
  beside,
}: {
  page: MoneyPage;
  onOpen: (href: Href) => void;
  /** Beside Money's own list, which leads to the other pages. */
  beside?: boolean;
}) {
  const t = useTheme();
  const money = useMoney();
  const today = dayKey(useNow(60_000));
  const title = MONEY_PAGES.find((p) => p.value === page)?.label ?? 'Money';
  const paper = usePaper('whole');
  return (
    <PageScroll {...paper} contentContainerStyle={[styles.content, { gap: t.space.md }]} keyboardShouldPersistTaps="handled">
      {!beside && <MoneyPills page={page} onOpen={onOpen} />}
      <PageHeader title={title} />
      {page === 'cashflow' && <CashflowPage money={money} today={today} onOpen={onOpen} />}
      {page === 'accounts' && <AccountsPage money={money} today={today} />}
      {page === 'transactions' && <TransactionsPage money={money} today={today} onRules={() => onOpen(moneyHref('rules'))} />}
      {page === 'budget' && <BudgetPage money={money} today={today} />}
      {page === 'planned' && <PlannedPage money={money} today={today} />}
      {(page === 'stocks' || page === 'crypto') && <InvestPage money={money} kind={page} />}
      {page === 'children' && <ChildrenPage money={money} today={today} />}
      {page === 'notes' && <NotesPage money={money} onOpen={onOpen} />}
      {page === 'rules' && <RulesPage money={money} />}
    </PageScroll>
  );
}

/** Under this the lists and tables of a Money page take two lines a row. */
const PHONE_MAX = 600;

/** The month and the last 12, what is still to pay, where the money went, and the newest payments. */
function CashflowPage({ money, today, onOpen }: { money: Money; today: string; onOpen: (href: Href) => void }) {
  const [picking, setPicking] = useState<Tx | null>(null);
  const month = monthOf(today);
  const left = leftToSpend(money.budget, money.txs, money.planned, today);
  const due = openPlanned(money.planned).filter((p) => ['Overdue', 'This month'].includes(plannedGroup(p, today)));
  const spending = spendingByCategory(money.txs.filter((x) => monthOf(x.date) === month));
  return (
    <>
      <GlassCard testID="cashflow">
        {money.txs.length ? <Cashflow txs={money.txs} month={month} /> : <Empty text="No payments yet: import a bank statement." />}
      </GlassCard>
      {(due.length > 0 || left !== null) && (
        <RowGroup>
          {due.length > 0 && (
            <NavRow
              title={`Planned bills in ${monthName(month)}`}
              value={kc(due.reduce((s, p) => s + p.amount, 0))}
              onPress={() => onOpen(moneyHref('planned'))}
            />
          )}
          {left !== null && (
            <NavRow
              strong
              title={`${left >= 0 ? 'Left of' : 'Over'} the ${kc(budgetTotal(money.budget, false))} budget`}
              value={kc(Math.abs(left))}
              onPress={() => onOpen(moneyHref('budget'))}
            />
          )}
        </RowGroup>
      )}
      {spending.length > 0 && (
        <Card title={`Spending in ${monthName(month)}`} testID="spending">
          <SpendingRing spending={spending} />
        </Card>
      )}
      {money.txs.length > 0 && (
        <RowGroup
          title="Latest transactions"
          right={<TextButton label={`All ${money.txs.length}`} onPress={() => onOpen(moneyHref('transactions'))} />}
          testID="latest"
        >
          {money.txs.slice(0, 6).map((x) => (
            <GodRow
              key={x.id}
              title={x.payee || x.note || '–'}
              line={dm(x.date)}
              right={<TxRight tx={x} stacked onPick={() => setPicking(x)} />}
            />
          ))}
        </RowGroup>
      )}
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
    </>
  );
}

function AccountsPage({ money, today }: { money: Money; today: string }) {
  const t = useTheme();
  const [sheet, setSheet] = useState<{ sheet: 'add' } | { sheet: 'balance' | 'change'; of: BankAccount } | null>(null);
  const close = () => setSheet(null);
  return (
    <>
      <View style={styles.toolbar}>
        <Button label="Add account" variant="secondary" onPress={() => setSheet({ sheet: 'add' })} />
      </View>
      <RowGroup testID="accounts">
        {money.accounts.map((a) => (
          <GodRow
            key={a.id}
            title={a.name}
            line={accountLine(a, today)}
            left={<AccountIcon type={a.type} />}
            right={
              <Text style={[styles.amount, { color: a.balance < 0 ? t.loss : t.ink }]}>
                {kc(a.type === 'loan' && a.balance ? -a.balance : a.balance)}
              </Text>
            }
            onPress={() => setSheet({ sheet: 'balance', of: a })}
          />
        ))}
        {!money.accounts.length && <Empty text="No accounts yet. Add each with its balance today; tap one to type a new balance." />}
      </RowGroup>
      {sheet?.sheet === 'add' && <AccountSheet money={money} onClose={close} />}
      {sheet?.sheet === 'balance' && (
        <BalanceSheet money={money} account={sheet.of} onChange={() => setSheet({ sheet: 'change', of: sheet.of })} onClose={close} />
      )}
      {sheet?.sheet === 'change' && <AccountSheet money={money} account={sheet.of} onClose={close} />}
    </>
  );
}

function NotesPage({ money, onOpen }: { money: Money; onOpen: (href: Href) => void }) {
  return (
    <>
      <View style={styles.toolbar}>
        <Button
          label="New note"
          variant="secondary"
          onPress={() =>
            void saveOrTell('Note not saved', async () => onOpen(`/note/${await money.newNote()}` as Href), { key: 'money:note' })
          }
        />
      </View>
      <RowGroup testID="money-note-list">
        {money.notes.map((n) => (
          <NavRow key={n.localId} title={n.title} value={dm(n.updated.slice(0, 10))} onPress={() => onOpen(`/note/${n.localId}` as Href)} />
        ))}
        {!money.notes.length && <Empty text="No money notes yet." />}
      </RowGroup>
    </>
  );
}

function TransactionsPage({ money, today, onRules }: { money: Money; today: string; onRules: () => void }) {
  const t = useTheme();
  const phone = useWindowSize().width < PHONE_MAX;
  const thisMonth = monthOf(today);
  const latest = money.txs[0] ? monthOf(money.txs[0].date) : thisMonth;
  const [month, setMonth] = useState(latest > thisMonth ? latest : thisMonth);
  const [query, setQuery] = useState('');
  const [chosen, setCat] = useState('all');
  const [picking, setPicking] = useState<Tx | null>(null);
  const [rule, setRule] = useState(false);
  const [adding, setAdding] = useState<'csv' | 'payment' | null>(null);

  const q = query.trim().toLowerCase();
  // A search looks through every month; otherwise the month shown.
  const inMonth = money.txs.filter((x) => q || monthOf(x.date) === month);
  const cats = [...new Set(inMonth.map((x) => x.category))].sort((a, b) => categoryLabel(a).localeCompare(categoryLabel(b)));
  // A month without the chosen category has no chip to let go of it: everything shows.
  const cat = cats.includes(chosen) ? chosen : 'all';
  const shown = inMonth.filter(
    (x) =>
      (cat === 'all' || x.category === cat) &&
      (!q || `${x.payee} ${x.note} ${x.category} ${categoryLabel(x.category)} ${x.amount}`.toLowerCase().includes(q)),
  );
  const flow = flowOf(month, money.txs);
  const spending = spendingByCategory(shown);
  const spent = spending.reduce((s, x) => s + x.spent, 0);
  const months = [...new Set(money.txs.map((x) => monthOf(x.date)))].sort();

  return (
    <>
      <View style={styles.toolbar}>
        <View style={styles.monthNav}>
          <Button label="‹" variant="secondary" accessibilityLabel="Previous month" onPress={() => setMonth((m) => shift(m, -1))} />
          <Text
            style={[t.type.body, { color: t.ink, fontWeight: '600', minWidth: 140, textAlign: 'center' }]}
          >{`${monthName(month)} ${month.slice(0, 4)}`}</Text>
          <Button label="›" variant="secondary" accessibilityLabel="Next month" onPress={() => setMonth((m) => shift(m, 1))} />
        </View>
        <TextField
          accessibilityLabel="Search payments"
          placeholder="Search all months"
          value={query}
          onChangeText={setQuery}
          containerStyle={{ flex: 1, minWidth: 180 }}
        />
        <Button label="Import bank CSV" variant="secondary" onPress={() => setAdding('csv')} />
        <Button label="Add payment" variant="secondary" onPress={() => setAdding('payment')} />
        <Button label="Rules" variant="secondary" onPress={onRules} />
      </View>
      {cats.length > 1 && (
        <View style={styles.chips}>
          <Chip label="All" accessibilityLabel="All categories" selected={cat === 'all'} onPress={() => setCat('all')} />
          {cats.map((c) => (
            <Chip
              key={c}
              label={categoryLabel(c)}
              accessibilityLabel={categoryLabel(c)}
              selected={cat === c}
              onPress={() => setCat(cat === c ? 'all' : c)}
            />
          ))}
        </View>
      )}
      {!q && (
        <View style={styles.kpis}>
          <Kpi n={kc(flow.income)} label="Income" />
          <Kpi n={kc(flow.expenses)} label="Expenses" />
          <Kpi n={`${flow.saved > 0 ? '+' : ''}${kc(flow.saved)}`} label="Saved" color={flow.saved >= 0 ? t.gain : t.loss} />
          <Kpi n={String(inMonth.length)} label="Payments" />
        </View>
      )}
      <CardGrid>
        <Span s={4}>
          <Card title={q ? 'Spending found' : `Spending in ${monthName(month)}`}>
            {spending.length ? (
              <SpendingRing
                stacked
                all
                spending={spending}
                right={(s) => {
                  const limit = money.budget.find((l) => l.category === s.category)?.monthly;
                  return `${kc(s.spent)}, ${Math.round((s.spent / spent) * 100)} %${limit ? ` of ${short(limit)}` : ''}`;
                }}
              />
            ) : (
              <Empty text="Nothing spent." />
            )}
          </Card>
        </Span>
        <Span s={8}>
          <Card title={q ? `${shown.length} found` : 'Payments'} testID="tx-list">
            {shown.length ? (
              <Lines>
                {shown.slice(0, 300).map((x) => (
                  <GodRow
                    key={x.id}
                    title={x.payee || x.note || '–'}
                    line={[dm(x.date), x.payee && x.note ? x.note : ''].filter(Boolean).join(', ')}
                    left={<Initial text={x.payee || x.note} color={colorOf(x.category)} />}
                    right={<TxRight tx={x} stacked={phone} onPick={() => setPicking(x)} />}
                  />
                ))}
              </Lines>
            ) : (
              <Empty text={money.txs.length ? 'No payments here.' : 'No payments yet: import a bank statement.'} />
            )}
            {shown.length > 300 && <Empty text={`The first 300 of ${shown.length}; search to narrow.`} />}
          </Card>
        </Span>
        <Span s={6}>
          <Card title="Where the money went">
            {topPayees(shown).length ? (
              topPayees(shown).map((p) => <TableRow key={p.payee} cells={[p.payee, `${p.count}×`, kc(p.spent)]} />)
            ) : (
              <Empty text="No spending." />
            )}
          </Card>
        </Span>
        <Span s={6}>
          <Card title="12 months">
            {months.length ? <TwelveMonths txs={money.txs} month={month} /> : <Empty text="No payments yet." />}
          </Card>
        </Span>
      </CardGrid>
      {adding === 'csv' && <CsvImportSheet rules={money.rules} onImport={money.importTxs} onClose={() => setAdding(null)} />}
      {adding === 'payment' && <PaymentSheet money={money} onClose={() => setAdding(null)} />}
      {picking && (
        <CategoryPicker
          title={`Category of ${picking.payee || picking.note || 'this payment'}`}
          value={picking.category}
          extra={
            picking.payee && picking.amount < 0 ? (
              <Chip
                label={`Also for every “${picking.payee}”`}
                accessibilityLabel="Make a rule for this payee"
                selected={rule}
                onPress={() => setRule(!rule)}
              />
            ) : null
          }
          onPick={(c) => {
            const tx = picking;
            if (rule && tx.payee && c !== 'Příjem') {
              // A rule for the payee goes first, and every earlier payment to them changes too.
              const row = { id: `r${Date.now().toString(36)}`, match: ruleWord(tx.payee), category: c };
              const job = async () => {
                await money.putRule(row, true);
                await money.setPayeeCategory(tx.payee, c);
              };
              void saveOrTell('Category not saved', job, { key: `money:${tx.id}` });
            } else void saveOrTell('Category not saved', () => money.setCategory(tx, c), { key: `money:${tx.id}` });
            setPicking(null);
            setRule(false);
          }}
          onClose={() => {
            setPicking(null);
            setRule(false);
          }}
        />
      )}
    </>
  );
}

/** A payee as a rule's word: rules take commas as "or", so "Novák, s.r.o." gives "novák". */
const ruleWord = (payee: string) => payee.toLowerCase().split(',')[0].trim() || payee.toLowerCase();

function shift(month: string, by: number) {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + by, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function BudgetPage({ money, today }: { money: Money; today: string }) {
  const t = useTheme();
  const phone = useWindowSize().width < PHONE_MAX;
  const [view, setView] = useState<'month' | 'year'>('month');
  const [edit, setEdit] = useState<BudgetLine | 'new' | null>(null);
  const month = monthOf(today);
  const txs = money.txs.filter((x) => (view === 'month' ? monthOf(x.date) === month : x.date.startsWith(month.slice(0, 4))));
  const spent = spendingByCategory(txs);
  const total = budgetTotal(money.budget, view === 'year');
  const used = spent.filter((s) => money.budget.some((l) => l.category === s.category)).reduce((s, x) => s + x.spent, 0);
  const outside = spent.filter((s) => !money.budget.some((l) => l.category === s.category));
  return (
    <>
      <View style={styles.toolbar}>
        <Segmented
          accessibilityLabel="Budget period"
          options={[
            { value: 'month', label: monthName(month) },
            { value: 'year', label: month.slice(0, 4) },
          ]}
          value={view}
          onChange={setView}
        />
        <Button label="Add budget line" variant="secondary" onPress={() => setEdit('new')} />
      </View>
      <View style={styles.kpis}>
        <Kpi n={kc(total)} label="Budget" />
        <Kpi n={kc(used)} label="Spent" />
        <Kpi n={kc(total - used)} label={total - used >= 0 ? 'Left' : 'Over'} color={total - used >= 0 ? t.gain : t.loss} />
      </View>
      <Card title="Per category" testID="budget-lines">
        {money.budget.length ? (
          <Lines>
            {money.budget.map((l) => {
              const s = spent.find((x) => x.category === l.category)?.spent ?? 0;
              const limit = view === 'year' ? l.yearly : l.monthly;
              return (
                <GodRow
                  key={l.id}
                  title={categoryLabel(l.category)}
                  label={`Change ${categoryLabel(l.category)} budget`}
                  line={`${kc(s)} of ${kc(limit)}${s > limit ? `, ${kc(s - limit)} over` : ''}`}
                  left={<View style={[styles.dot, { backgroundColor: colorOf(l.category) }]} />}
                  right={
                    <View style={{ width: phone ? 72 : 140 }}>
                      <Progress value={s} max={limit} color={colorOf(l.category)} height={8} />
                    </View>
                  }
                  onPress={() => setEdit(l)}
                />
              );
            })}
          </Lines>
        ) : (
          <Empty text="No budget yet. Add a limit for each category you want to watch." />
        )}
      </Card>
      {outside.length > 0 && (
        <Card title="Spent outside the budget">
          {outside.map((s) => (
            <LegendRow key={s.category} color={colorOf(s.category)} label={categoryLabel(s.category)} right={kc(s.spent)} />
          ))}
        </Card>
      )}
      <Text style={[t.type.small, { color: t.onWall2 }]}>Spending is counted from the payments’ categories.</Text>
      {edit && <BudgetSheet money={money} line={edit === 'new' ? undefined : edit} onClose={() => setEdit(null)} />}
    </>
  );
}

function PlannedPage({ money, today }: { money: Money; today: string }) {
  const t = useTheme();
  const [edit, setEdit] = useState<Planned | 'new' | null>(null);
  const groups: PlannedGroup[] = ['Overdue', 'This month', 'Later', 'No date', 'Paid'];
  const sorted = [...money.planned].sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'));
  const open = money.planned.filter((p) => !p.paid);
  const month = monthOf(today);
  const coming = nextMonth(month);
  // This month's, and what is overdue from before.
  const toPay = open.filter((p) => ['Overdue', 'This month'].includes(plannedGroup(p, today))).reduce((s, p) => s + p.amount, 0);
  const regular = regularMonthly(open);
  return (
    <>
      <View style={styles.toolbar}>
        <Button label="Add planned expense" variant="secondary" onPress={() => setEdit('new')} />
      </View>
      <View style={styles.kpis}>
        <Kpi n={kc(toPay)} label={`Still to pay in ${monthName(month)}`} />
        <Kpi n={kc(dueIn(open, coming))} label={`Due in ${monthName(coming)}`} />
        {regular > 0 && <Kpi n={kc(regular)} label="Regular payments, a month on average" />}
      </View>
      {money.planned.length ? (
        groups.map((g) => {
          const items = sorted.filter((p) => plannedGroup(p, today) === g);
          if (!items.length) return null;
          return (
            <Card key={g} title={g} testID={`planned-${g}`}>
              <Lines>
                {items.map((p) => (
                  <GodRow
                    key={p.id}
                    title={p.item}
                    label={`Change ${p.item}`}
                    line={[p.date ? dm(p.date) : '', regularLabel(p), categoryLabel(p.category)].filter(Boolean).join(', ')}
                    left={<PlannedTick item={p} onTick={() => payOrTell(money, p)} />}
                    right={
                      <Text style={[t.type.small, { color: g === 'Overdue' ? t.loss : t.ink, fontWeight: '600' }]}>{kc(p.amount)}</Text>
                    }
                    onPress={() => setEdit(p)}
                  />
                ))}
              </Lines>
            </Card>
          );
        })
      ) : (
        <Card title="Planned expenses">
          <Empty text="Nothing planned. Add the bills you know are coming; they come off what is left to spend." />
        </Card>
      )}
      {edit && <PlannedSheet money={money} item={edit === 'new' ? undefined : edit} onClose={() => setEdit(null)} />}
    </>
  );
}

function InvestPage({ money, kind }: { money: Money; kind: 'stocks' | 'crypto' }) {
  const t = useTheme();
  const phone = useWindowSize().width < PHONE_MAX;
  const Rows = phone ? Lines : Fragment; // a table draws its own lines
  const crypto = kind === 'crypto';
  const trades = crypto ? money.crypto : money.stocks;
  const pos = positions(trades);
  const prices = usePrices(
    ...((crypto ? [[], pos.filter((p) => p.qty > 0).map((p) => p.symbol)] : [pos.filter((p) => p.qty > 0).map((p) => p.symbol), []]) as [
      string[],
      string[],
    ]),
  );
  const vs = valued(pos, crypto ? prices.crypto : prices.stocks);
  const tot = totals(vs, pos);
  const [edit, setEdit] = useState<Trade | 'new' | null>(null);
  const missing = vs.filter((v) => !v.quote && prices.missing.includes(v.symbol)).map((v) => v.symbol);
  return (
    <>
      <View style={styles.toolbar}>
        <Button label="Add trade" variant="secondary" onPress={() => setEdit('new')} />
        <Button
          label={prices.status === 'loading' ? 'Updating…' : 'Update prices'}
          variant="secondary"
          onPress={() => void prices.refresh()}
        />
        <Text style={[t.type.small, { color: t.onWall2 }]}>{pricesAge(prices.at)}</Text>
      </View>
      {missing.length > 0 && (
        <Text style={[t.type.small, { color: t.onWall2 }]}>
          {`No price for ${missing.join(', ')}: counted at what you paid. ${crypto ? 'Use the coin’s CoinGecko id (bitcoin, ethereum).' : 'Use the symbol as Yahoo Finance writes it (VWCE.DE, CEZ.PR).'}`}
        </Text>
      )}
      <View style={styles.kpis}>
        <Kpi n={kc(tot.value)} label="Value" />
        <Kpi n={kc(tot.cost)} label="Paid for what you hold" />
        <Kpi
          n={`${tot.gain >= 0 ? '+' : '−'}${kc(Math.abs(tot.gain))}`}
          label={`Gain ${pct(tot.gainPct)}`}
          color={tot.gain >= 0 ? t.gain : t.loss}
        />
        <Kpi
          n={`${tot.realised >= 0 ? '+' : '−'}${kc(Math.abs(tot.realised))}`}
          label="Gain on sales"
          color={tot.realised >= 0 ? t.gain : t.loss}
        />
      </View>
      <Card title="Holdings" testID="holdings">
        {!phone && <TableRow head cells={['Name', 'Amount', 'Price', 'Value', 'Gain']} />}
        {vs.length ? (
          <Rows>
            {vs.map((v, i) =>
              phone ? (
                // Five columns do not fit a phone: the same facts on two lines, as on the Money page.
                <GodRow
                  key={v.symbol}
                  title={v.name}
                  line={`${v.qty.toLocaleString('cs-CZ', { maximumFractionDigits: 8 })} × ${v.quote ? `${v.quote.price.toLocaleString('cs-CZ', { maximumFractionDigits: 2 })} ${v.quote.currency}` : 'no price yet'}`}
                  left={
                    <Ticker
                      text={ticker(v.symbol, crypto)}
                      color={(crypto ? ['#F7931A', '#627EEA', '#14F195'] : ['#0A84FF', '#1d4ed8', '#3a3a3c'])[i % 3]}
                    />
                  }
                  right={
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={[t.type.small, { color: t.ink, fontWeight: '600' }]}>{kc(v.value)}</Text>
                      {v.quote ? <Signed text={`${kc(v.gain)}, ${pct(v.gainPct)}`} n={v.gain} /> : null}
                    </View>
                  }
                />
              ) : (
                <TableRow
                  key={v.symbol}
                  cells={[
                    <View key="n" style={styles.nameCell}>
                      <Ticker
                        text={ticker(v.symbol, crypto)}
                        color={(crypto ? ['#F7931A', '#627EEA', '#14F195'] : ['#0A84FF', '#1d4ed8', '#3a3a3c'])[i % 3]}
                      />
                      <Text numberOfLines={1} style={[t.type.small, { color: t.ink, flex: 1 }]}>
                        {v.name}
                      </Text>
                    </View>,
                    v.qty.toLocaleString('cs-CZ', { maximumFractionDigits: 8 }),
                    v.quote ? `${v.quote.price.toLocaleString('cs-CZ', { maximumFractionDigits: 2 })} ${v.quote.currency}` : '–',
                    kc(v.value),
                    v.quote ? <Signed key="g" text={`${kc(v.gain)}, ${pct(v.gainPct)}`} n={v.gain} /> : '–',
                  ]}
                />
              ),
            )}
          </Rows>
        ) : (
          <Empty
            text={
              crypto
                ? 'No coins yet. Add what you hold as a trade without a date.'
                : 'No stocks yet. Add what you hold as a trade without a date.'
            }
          />
        )}
      </Card>
      <Card title="Trades" testID="trades">
        {!phone && <TableRow head cells={['Date', 'Buy / sell', 'Amount', 'Total']} />}
        <Rows>
          {[...trades]
            .sort(tradeOrder)
            .reverse()
            .map((x) =>
              phone ? (
                <GodRow
                  key={x.id}
                  title={`${x.side === 'buy' ? 'Buy' : 'Sell'} ${ticker(x.symbol, crypto)}`}
                  label={`Change trade ${x.symbol} ${x.date}`}
                  line={`${x.date ? `${dm(x.date)} ${x.date.slice(0, 4)}` : 'held before'}, ${x.qty.toLocaleString('cs-CZ', { maximumFractionDigits: 8 })}${crypto ? '' : ' pieces'}`}
                  right={<Text style={[t.type.small, { color: t.ink, fontWeight: '600' }]}>{kc(x.total)}</Text>}
                  onPress={() => setEdit(x)}
                />
              ) : (
                <TableRow
                  key={x.id}
                  label={`Change trade ${x.symbol} ${x.date}`}
                  onPress={() => setEdit(x)}
                  cells={[
                    `${x.date ? dm(x.date) + ' ' + x.date.slice(0, 4) : 'held before'}, ${ticker(x.symbol, crypto)}`,
                    x.side === 'buy' ? 'Buy' : 'Sell',
                    x.qty.toLocaleString('cs-CZ', { maximumFractionDigits: 8 }),
                    kc(x.total),
                  ]}
                />
              ),
            )}
        </Rows>
        {!trades.length && <Empty text="No trades yet." />}
      </Card>
      {edit && <TradeSheet kind={kind} money={money} trade={edit === 'new' ? undefined : edit} onClose={() => setEdit(null)} />}
    </>
  );
}

function ChildrenPage({ money, today }: { money: Money; today: string }) {
  const t = useTheme();
  const [edit, setEdit] = useState<Account | 'new' | null>(null);
  return (
    <>
      <View style={styles.toolbar}>
        <Button label="Add savings account" variant="secondary" onPress={() => setEdit('new')} />
      </View>
      {money.kids.length ? (
        <CardGrid>
          {money.kids.map((a, i) => {
            const m = monthsToGoal(a);
            return (
              <Span key={a.id} s={6}>
                <Card
                  title={a.child}
                  testID={`child-${a.child}`}
                  right={<Button label="Change" variant="secondary" onPress={() => setEdit(a)} />}
                >
                  <View style={styles.childHead}>
                    <Initial text={a.child} color={['#30D158', '#0A84FF', '#FF375F', '#FF9F0A'][i % 4]} />
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: t.ink, fontSize: 26, fontWeight: '700' }}>{kc(a.balance)}</Text>
                      <Text
                        style={[t.type.small, { color: t.mute }]}
                      >{`${a.account || 'Savings'}${a.monthly ? `, ${kc(a.monthly)} a month` : ''}`}</Text>
                    </View>
                  </View>
                  {a.goal > 0 && (
                    <View style={{ gap: 6, marginTop: 10 }}>
                      <View style={styles.goalRow}>
                        <Progress value={a.balance} max={a.goal} color="#30D158" height={10} />
                        <Text
                          style={[t.type.small, { color: t.ink, fontWeight: '600' }]}
                        >{`${Math.round((a.balance / a.goal) * 100)} %`}</Text>
                      </View>
                      <Text
                        style={[t.type.small, { color: t.mute }]}
                      >{`Goal ${kc(a.goal)}, ${goalIn(m)}${goalMonth(m, today) ? ` (${goalMonth(m, today)})` : ''}`}</Text>
                    </View>
                  )}
                  {a.monthly > 0 && (
                    <View style={{ marginTop: 10 }}>
                      <TableRow head cells={['At the same deposit', 'Balance']} />
                      {[1, 5, 10].map((y) => (
                        <TableRow key={y} cells={[`In ${y} year${y === 1 ? '' : 's'}`, kc(projection(a, y))]} />
                      ))}
                      <Text style={[t.type.small, { color: t.mute, marginTop: 4 }]}>Deposits only, without interest.</Text>
                    </View>
                  )}
                </Card>
              </Span>
            );
          })}
        </CardGrid>
      ) : (
        <Card title="Children’s savings">
          <Empty text="No accounts yet. Add each child’s savings with the balance, the monthly deposit and the goal." />
        </Card>
      )}
      {edit && <ChildSheet money={money} account={edit === 'new' ? undefined : edit} onClose={() => setEdit(null)} />}
    </>
  );
}

function RulesPage({ money }: { money: Money }) {
  const t = useTheme();
  const [edit, setEdit] = useState<Rule | 'new' | null>(null);
  const [asked, setAsked] = useState<Map<string, CategoryChange> | null>(null);
  const count = (n: number) => `${n} payment${n === 1 ? '' : 's'}`;
  const sort = (changes: Map<string, CategoryChange>) => {
    setAsked(null);
    const back = new Map([...changes].map(([id, c]) => [id, { from: c.to, to: c.from }]));
    void saveOrTell('Payments not sorted', () => money.changeCategories(changes), { key: 'money:sort' }).then((ok) => {
      if (ok)
        offerUndo(
          `${count(changes.size)} sorted again`,
          () => void saveOrTell('Payments not sorted', () => money.changeCategories(back), { key: 'money:sort' }),
          10_000,
        );
    });
  };
  return (
    <>
      <Text style={[t.type.body, { color: t.onWall2 }]}>
        A payment gets the category of the first rule whose word is in its payee or message; income is always Income, anything else Other.
        {money.customRules ? '' : ' These are the starting rules; changing one saves your own list.'}
      </Text>
      <View style={styles.toolbar}>
        <Button label="Add rule" variant="secondary" onPress={() => setEdit('new')} />
        <Button
          label="Sort all payments again"
          variant="secondary"
          disabled={!money.txs.length}
          onPress={() => setAsked(sortChanges(money.txs, money.rules))}
        />
      </View>
      {asked && (
        <View style={styles.toolbar}>
          <Text accessibilityRole="alert" style={[t.type.body, { color: t.ink, flexShrink: 1 }]}>
            {asked.size
              ? `${count(asked.size)} ${asked.size === 1 ? 'gets' : 'get'} another category. The ones you picked one by one stay.`
              : 'Every payment already has the category the rules give it.'}
          </Text>
          <Button label={asked.size ? 'Cancel' : 'OK'} variant="secondary" onPress={() => setAsked(null)} />
          {asked.size > 0 && <Button label={`Sort ${count(asked.size)}`} onPress={() => sort(asked)} />}
        </View>
      )}
      <Card title="Rules" testID="rules">
        <Lines>
          {money.rules.map((r) => (
            <GodRow
              key={r.id}
              title={r.match}
              label={`Change rule ${r.match}`}
              line={categoryLabel(r.category)}
              left={<View style={[styles.dot, { backgroundColor: colorOf(r.category) }]} />}
              onPress={() => setEdit(r)}
            />
          ))}
        </Lines>
      </Card>
      {edit && <RuleSheet money={money} rule={edit === 'new' ? undefined : edit} onClose={() => setEdit(null)} />}
    </>
  );
}

const styles = StyleSheet.create({
  amount: { fontSize: 16, flexShrink: 0 },
  content: { padding: 16, paddingBottom: 120, maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center' },
  toolbar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  monthNav: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  kpis: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  dot: { width: 12, height: 12, borderRadius: 6 },
  nameCell: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  childHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  goalRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
