// Money (spec 8.17; Apple redesign, 24 Dec 2026): the total wealth and what it is made of, then the month's pages. On a
// wide PC window the chosen page stands beside them (Cashflow first), elsewhere it opens on its own and the cashflow
// chart is on this page. Rearrange orders and hides the lines, for both devices.
import type { Href } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { dayKey } from '../days/dates';
import { Empty } from '../god/godUi';
import { useSettings } from '../notes/NotesContext';
import { useSharedSettings } from '../settings/useSharedSettings';
import { Card } from '../ui/Card';
import { moveCard, toggleHidden } from '../ui/cardLayout';
import { EditRow, HiddenCard } from '../ui/EditFrame';
import { GlassCard } from '../ui/glass';
import { ListPage } from '../ui/ListPage';
import { saveOrTell } from '../ui/notice';
import { Lines, NavRow, ROWS_PAD, RowGroup } from '../ui/Rows';
import { useSplit } from '../ui/Sheet';
import { useNow } from '../ui/useNow';
import { useTheme } from '../ui/useTheme';
import { AccountSheet } from './accountForms';
import { Cashflow } from './charts';
import { MONEY_CARD_NAMES, MONTH_LINES, WEALTH_LINES, type MoneyLayout, type MoneyLine } from './moneyLayout';
import { flowOf, kc, leftToSpend, monthName, monthOf, openPlanned, pct, signedKc } from './moneyModel';
import { MoneyPageScreen } from './MoneyPageScreen';
import { CsvImportSheet } from './moneySheets';
import { Dot, moneyHref, type MoneyPage } from './moneyUi';
import { useMoney } from './useMoney';
import { pricesAge } from './usePrices';
import { useWealth, type Wealth } from './useWealth';
import { usePaper } from '../ui/paper';
import { ReorderGroup } from '../ui/Reorder';

const COLORS = { accounts: '#0A84FF', stocks: '#5E5CE6', crypto: '#FF9F0A', children: '#30D158' };

export function MoneyScreen({ onOpen, page }: { onOpen: (href: Href) => void; page?: MoneyPage }) {
  const t = useTheme();
  const split = useSplit();
  const money = useMoney();
  const wealth = useWealth(money);
  const { prices } = wealth;
  const today = dayKey(useNow(60_000));
  const month = monthOf(today);
  const [sheet, setSheet] = useState<'csv' | 'account' | null>(null);
  const [editing, setEditing] = useState(false);
  const { moneyLayout } = useSharedSettings();
  const settings = useSettings();
  const change = (fn: (l: MoneyLayout) => MoneyLayout) =>
    void saveOrTell('The order was not saved', () => settings.update((now) => ({ moneyLayout: fn(now.moneyLayout) })));

  const left = leftToSpend(money.budget, money.txs, money.planned, today);
  const flow = flowOf(month, money.txs);
  const inMonth = money.txs.filter((x) => monthOf(x.date) === month).length;
  const bills = openPlanned(money.planned);
  const late = bills.filter((p) => p.date && p.date < today).length;
  const nothing = wealth.accounts === null && wealth.stocks === null && wealth.crypto === null && wealth.children === null;
  const sub =
    nothing && !money.txs.length && !money.budget.length
      ? 'Add an account or import a bank statement to begin'
      : left === null
        ? `${kc(flow.expenses)} spent in ${monthName(month)}`
        : left >= 0
          ? `${kc(left)} left to spend in ${monthName(month)} after planned bills`
          : `${kc(-left)} over the ${monthName(month)} budget, planned bills included`;

  const sum = (n: number | null) => (n === null ? 'None yet' : kc(n));
  const values: Record<MoneyLine, string> = {
    accounts: sum(wealth.accounts),
    stocks: sum(wealth.stocks),
    crypto: sum(wealth.crypto),
    children: sum(wealth.children),
    cashflow: inMonth ? signedKc(flow.saved) : 'None yet',
    budget: left === null ? 'None yet' : left >= 0 ? `${kc(left)} left` : `${kc(-left)} over`,
    planned: bills.length ? `${bills.length} ${bills.length === 1 ? 'bill' : 'bills'}` : 'None',
    transactions: inMonth ? `${inMonth} this month` : 'None this month',
    notes: money.notes.length ? String(money.notes.length) : 'None yet',
  };
  const lines = (group: readonly MoneyLine[]) =>
    moneyLayout.order.filter((id): id is MoneyLine => (group as readonly string[]).includes(id) && !moneyLayout.hidden.includes(id));
  const lineRows = (group: readonly MoneyLine[], ids: MoneyLine[]) =>
    ids.map((id, i) =>
      editing ? (
        <EditRow
          key={id}
          id={id}
          first={i === 0}
          last={i === ids.length - 1}
          name={MONEY_CARD_NAMES[id]}
          testID={`money-${id}`}
          onHide={() => change((l) => toggleHidden(l, id))}
        />
      ) : (
        <NavRow
          key={id}
          id={id}
          testID={`money-${id}`}
          title={MONEY_CARD_NAMES[id]}
          left={id in COLORS ? <Dot color={COLORS[id as keyof typeof COLORS]} /> : undefined}
          warn={id === 'planned' && late ? `${late} overdue` : undefined}
          value={values[id]}
          onPress={() => onOpen(moneyHref(id))}
        />
      ),
    );
  const rows = (group: readonly MoneyLine[], ids = lines(group)) => (
    <ReorderGroup
      onMove={(id, by) => change((l) => moveCard(l, id as MoneyLine, by, (other) => !(group as readonly string[]).includes(other)))}
    >
      {lineRows(group, ids)}
    </ReorderGroup>
  );
  const hidden = moneyLayout.hidden.filter((id): id is MoneyLine => ([...WEALTH_LINES, ...MONTH_LINES] as string[]).includes(id));
  // Where the month's page does not stand beside this one, its chart is here instead of its line.
  const chart = !split && !editing && lines(MONTH_LINES).includes('cashflow');
  const priced = wealth.stocks !== null || wealth.crypto !== null;
  const paper = usePaper('whole');

  return (
    <ListPage
      paper={paper}
      picture="MONEY.webp"
      title="Money"
      sub={sub}
      action={{
        label: 'Import bank CSV',
        onPress: () => setSheet('csv'),
        phone: { in: 'menu', icon: ['upload', 'square.and.arrow.up'] },
      }}
      links={[
        {
          label: 'Add account',
          onPress: () => setSheet('account'),
          phone: { in: 'new', name: 'Account', icon: ['account_balance', 'building.columns'] },
        },
        {
          label: prices.status === 'loading' ? 'Updating…' : 'Update prices',
          onPress: () => void prices.refresh(),
          phone: { in: 'menu', icon: ['sync', 'arrow.triangle.2.circlepath'] },
        },
        {
          label: editing ? 'Done' : 'Rearrange',
          onPress: () => setEditing(!editing),
          // While it is on, its end is in sight.
          phone: editing ? { in: 'top', icon: ['check', 'checkmark'] } : { in: 'menu', icon: ['swap_vert', 'arrow.up.arrow.down'] },
        },
        {
          label: 'New note',
          onPress: () =>
            void saveOrTell('Note not saved', async () => onOpen(`/note/${await money.newNote()}` as Href), { key: 'money:note' }),
          phone: { in: 'new', name: 'Money note', icon: ['description', 'doc.text'] },
        },
      ]}
      open={page ?? 'cashflow'}
      detail={<MoneyPageScreen key={page ?? 'cashflow'} page={page ?? 'cashflow'} onOpen={onOpen} beside />}
      list={
        <>
          {priced && (prices.status === 'no-helper' || prices.status === 'error') ? (
            <Text accessibilityRole="alert" style={[t.type.small, { color: t.onWall2 }]}>
              {prices.status === 'error'
                ? 'Prices could not be updated (offline, or the helper has no prices yet). The last prices stay.'
                : 'Prices need the helper; it is not set up on this device.'}
            </Text>
          ) : null}
          <GlassCard testID="money-wealth" style={ROWS_PAD}>
            <Total wealth={wealth} nothing={nothing} age={priced ? pricesAge(prices.at) : ''} />
            <Lines>
              {rows(WEALTH_LINES)}
              {wealth.loans > 0 && !editing && (
                <NavRow
                  left={<Dot color="#6E6E73" />}
                  title="Loans"
                  value={kc(-wealth.loans)}
                  onPress={() => onOpen(moneyHref('accounts'))}
                />
              )}
            </Lines>
          </GlassCard>
          {chart && (
            <Card title="Cashflow" testID="money-cashflow">
              {money.txs.length ? <Cashflow txs={money.txs} month={month} /> : <Empty text="No payments yet: import a bank statement." />}
            </Card>
          )}
          <RowGroup title="Month">{rows(MONTH_LINES, chart ? lines(MONTH_LINES).filter((id) => id !== 'cashflow') : undefined)}</RowGroup>
          {editing &&
            hidden.map((id) => <HiddenCard key={id} name={MONEY_CARD_NAMES[id]} onShow={() => change((l) => toggleHidden(l, id))} />)}
        </>
      }
      sheet={
        <>
          {sheet === 'account' && <AccountSheet money={money} onClose={() => setSheet(null)} />}
          {sheet === 'csv' && <CsvImportSheet rules={money.rules} onImport={money.importTxs} onClose={() => setSheet(null)} />}
        </>
      }
    />
  );
}

/** The one large number, what the investments made, and how it is split. */
function Total({ wealth, nothing, age }: { wealth: Wealth; nothing: boolean; age: string }) {
  const t = useTheme();
  const parts = WEALTH_LINES.map((id) => ({ id, amount: wealth[id] ?? 0 })).filter((p) => p.amount > 0);
  return (
    <View style={styles.total}>
      <Text style={[styles.small, { color: t.mute }]}>Total wealth</Text>
      {nothing ? (
        <Empty text="Nothing to add up yet: add an account or a trade." />
      ) : (
        <>
          <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.sum, { color: t.ink }]}>
            {kc(wealth.total)}
          </Text>
          {parts.length > 0 && (
            <View style={styles.split}>
              {parts.map((p) => (
                <View key={p.id} style={{ flex: p.amount, backgroundColor: COLORS[p.id] }} />
              ))}
            </View>
          )}
          {wealth.pricedCost > 0 && (
            <Text style={[styles.small, { color: wealth.gain >= 0 ? t.gain : t.loss }]}>
              {`${wealth.gain >= 0 ? '▲' : '▼'} ${kc(Math.abs(wealth.gain))}, ${pct((wealth.gain / wealth.pricedCost) * 100)} on investments`}
            </Text>
          )}
          {!!age && <Text style={[styles.small, { color: t.mute }]}>{age}</Text>}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  total: { paddingVertical: 10, gap: 4 },
  small: { fontSize: 14, lineHeight: 18 },
  sum: { fontSize: 34, lineHeight: 41, fontWeight: '700' },
  split: { flexDirection: 'row', gap: 2, height: 8, borderRadius: 4, overflow: 'hidden', marginVertical: 4 },
});
