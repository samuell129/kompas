// What everything adds up to: accounts, stocks and crypto at today's prices, and the children's savings, less the loans.
import { accountTotals } from './accounts';
import { positions, totals, valued } from './moneyModel';
import type { Money } from './useMoney';
import { usePrices } from './usePrices';

export function useWealth(money: Money) {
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
  return {
    prices,
    accounts: money.accounts.length ? accounts.money : null,
    loans: accounts.loans,
    stocks: stocks.length ? st.value : null,
    crypto: coins.length ? ct.value : null,
    children: money.kids.length ? kids : null,
    total: accounts.money + st.value + ct.value + kids - accounts.loans,
    gain: st.gain + ct.gain,
    /** What the holdings with a known price cost: the gain is a share of it. */
    pricedCost: [...stocks, ...coins].filter((v) => v.quote).reduce((s, v) => s + v.cost, 0),
  };
}
export type Wealth = ReturnType<typeof useWealth>;
