/** @jest-environment node */
import { coinQuotes, stockQuotes, symbolsOf } from '../../helper/src/prices';

const chart = (price: number, currency: string, prev?: number, name?: string) => ({
  chart: { result: [{ meta: { regularMarketPrice: price, currency, chartPreviousClose: prev, longName: name } }] },
});
function web(map: Record<string, unknown>) {
  const asked: string[] = [];
  const get = async (url: string) => {
    asked.push(url);
    const key = Object.keys(map).find((k) => url.includes(k));
    if (!key) throw new Error('404 ' + url);
    return map[key];
  };
  return { get, asked };
}

test('symbols: cleaned, upper case for stocks, lower for coins, no repeats, nothing odd', () => {
  expect(symbolsOf(' vwce.de, CEZ.PR,vwce.de, <x>,')).toEqual(['VWCE.DE', 'CEZ.PR']);
  expect(symbolsOf('Bitcoin,ethereum,../x', true)).toEqual(['bitcoin', 'ethereum']);
  expect(symbolsOf(null)).toEqual([]);
});

test('stocks in Kč: CZK as is, EUR through one rate asked once, pence to pounds, unknown is missing', async () => {
  const { get, asked } = web({
    'chart/CEZ.PR': chart(1004, 'CZK', 1012, 'ČEZ'),
    'chart/VWCE.DE': chart(124.6, 'EUR', 124),
    'chart/SAP.DE': chart(200, 'EUR'),
    'chart/EURCZK%3DX': chart(25.1, 'CZK'),
    'chart/VUSA.L': chart(9000, 'GBp', 9100),
    'chart/GBPCZK%3DX': chart(29, 'CZK'),
  });
  const r = await stockQuotes(['CEZ.PR', 'VWCE.DE', 'SAP.DE', 'VUSA.L', 'NOPE'], get);
  expect(r.quotes['CEZ.PR']).toMatchObject({ priceKc: 1004, currency: 'CZK', name: 'ČEZ' });
  expect(r.quotes['CEZ.PR'].change).toBeCloseTo(-0.79, 2);
  expect(r.quotes['VWCE.DE'].priceKc).toBeCloseTo(3127.46, 2);
  expect(r.quotes['VUSA.L']).toMatchObject({ price: 90, currency: 'GBP', priceKc: 2610 });
  expect(r.quotes['VUSA.L'].change).toBeCloseTo(-1.1, 1);
  expect(r.missing).toEqual(['NOPE']);
  expect(asked.filter((u) => u.includes('EURCZK'))).toHaveLength(1);
});

test('coins in Kč from one CoinGecko call; a coin it does not know is missing; CoinGecko down = all missing', async () => {
  const { get, asked } = web({ 'simple/price': { bitcoin: { czk: 2120400, czk_24h_change: 1.5 } } });
  const r = await coinQuotes(['bitcoin', 'nocoin'], get);
  expect(r.quotes.bitcoin).toEqual({ price: 2120400, currency: 'CZK', priceKc: 2120400, change: 1.5 });
  expect(r.missing).toEqual(['nocoin']);
  expect(asked).toHaveLength(1);
  expect((await coinQuotes(['bitcoin'], web({}).get)).missing).toEqual(['bitcoin']);
  expect(await coinQuotes([], get)).toEqual({ quotes: {}, missing: [] });
});

test('the day’s change is counted from the previous close: the chart asked for is one day long', async () => {
  // Yahoo's chartPreviousClose is the close before the chart's first day, so a longer chart gives a longer change.
  const { get, asked } = web({ MSFT: chart(458.76, 'USD', 452.15), USDCZK: chart(21, 'CZK') });
  const { quotes } = await stockQuotes(['MSFT'], get);
  expect(asked.every((u) => u.includes('range=1d'))).toBe(true);
  expect(quotes.MSFT.change).toBeCloseTo(1.46, 2);
});
