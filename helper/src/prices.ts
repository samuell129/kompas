// Prices for Money (Stage 8, spec risk 5): stock prices from Yahoo Finance's chart endpoint and coin
// prices from CoinGecko, all turned into Kč. A web page cannot ask Yahoo itself (no CORS), so the helper
// asks for it. Nothing is stored; a symbol that cannot be priced is listed in `missing`.
import type { Env } from './env';
import { json, type Ctx } from './http';

export interface Quote {
  price: number;
  currency: string;
  priceKc: number;
  change: number;
  name?: string;
}
type GetJson = (url: string) => Promise<unknown>;

const STOCK = /^[A-Z0-9][A-Z0-9.^=-]{0,19}$/;
const COIN = /^[a-z0-9][a-z0-9-]{0,49}$/;
const MAX = 40;

/** The comma-separated list, cleaned, without repeats, at most 40. */
export function symbolsOf(v: string | null, coin = false): string[] {
  const list = (v ?? '')
    .split(',')
    .map((s) => (coin ? s.trim().toLowerCase() : s.trim().toUpperCase()))
    .filter((s) => (coin ? COIN : STOCK).test(s));
  return [...new Set(list)].slice(0, MAX);
}

interface ChartMeta {
  regularMarketPrice?: number;
  chartPreviousClose?: number;
  previousClose?: number;
  currency?: string;
  longName?: string;
  shortName?: string;
}
const metaOf = (data: unknown): ChartMeta | undefined =>
  (data as { chart?: { result?: { meta?: ChartMeta }[] } })?.chart?.result?.[0]?.meta;

const chartUrl = (symbol: string) => `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=1d&interval=1d`;

/** Kč for one unit of `currency` (CZK is 1); null when Yahoo has no rate. */
async function rate(currency: string, get: GetJson, cache: Map<string, number | null>): Promise<number | null> {
  if (currency === 'CZK') return 1;
  if (cache.has(currency)) return cache.get(currency) ?? null;
  let r: number | null = null;
  try {
    r = metaOf(await get(chartUrl(`${currency}CZK=X`)))?.regularMarketPrice ?? null;
  } catch {
    r = null;
  }
  cache.set(currency, r);
  return r;
}

export async function stockQuotes(symbols: string[], get: GetJson): Promise<{ quotes: Record<string, Quote>; missing: string[] }> {
  const quotes: Record<string, Quote> = {};
  const missing: string[] = [];
  const rates = new Map<string, number | null>();
  for (const symbol of symbols) {
    try {
      const m = metaOf(await get(chartUrl(symbol)));
      let price = m?.regularMarketPrice;
      let currency = m?.currency ?? '';
      if (typeof price !== 'number' || !currency) throw new Error('no price');
      const prev = m?.chartPreviousClose ?? m?.previousClose;
      if (currency === 'GBp' || currency === 'GBX') {
        price /= 100; // London quotes in pence
        currency = 'GBP';
      }
      const r = await rate(currency, get, rates);
      if (r === null) throw new Error('no rate');
      const prevPrice = typeof prev === 'number' ? (m?.currency === 'GBp' || m?.currency === 'GBX' ? prev / 100 : prev) : 0;
      quotes[symbol] = {
        price,
        currency,
        priceKc: price * r,
        change: prevPrice ? ((price - prevPrice) / prevPrice) * 100 : 0,
        name: m?.longName || m?.shortName || undefined,
      };
    } catch {
      missing.push(symbol);
    }
  }
  return { quotes, missing };
}

export async function coinQuotes(ids: string[], get: GetJson): Promise<{ quotes: Record<string, Quote>; missing: string[] }> {
  if (!ids.length) return { quotes: {}, missing: [] };
  const quotes: Record<string, Quote> = {};
  try {
    const data = (await get(
      `https://api.coingecko.com/api/v3/simple/price?ids=${ids.map(encodeURIComponent).join(',')}&vs_currencies=czk&include_24hr_change=true`,
    )) as Record<string, { czk?: number; czk_24h_change?: number }>;
    for (const id of ids) {
      const p = data?.[id]?.czk;
      if (typeof p === 'number') quotes[id] = { price: p, currency: 'CZK', priceKc: p, change: data[id].czk_24h_change ?? 0 };
    }
  } catch {
    // CoinGecko down or limited: every coin is missing
  }
  return { quotes, missing: ids.filter((id) => !quotes[id]) };
}

const jsonGetter =
  (fetchFn: typeof fetch): GetJson =>
  async (url) => {
    const res = await fetchFn(url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Kompas/1.0)', Accept: 'application/json' } });
    if (!res.ok) throw new Error(`${new URL(url).host} answered ${res.status}`);
    return res.json();
  };

/** GET /prices?stocks=VWCE.DE,CEZ.PR&crypto=bitcoin,ethereum */
export async function pricesRoute(ctx: Ctx, _env: Env): Promise<Response | null> {
  if (ctx.url.pathname !== '/prices' || ctx.req.method !== 'GET') return null;
  const get = jsonGetter(ctx.fetch);
  const stocks = await stockQuotes(symbolsOf(ctx.url.searchParams.get('stocks')), get);
  const coins = await coinQuotes(symbolsOf(ctx.url.searchParams.get('crypto'), true), get);
  return json(
    { stocks: stocks.quotes, crypto: coins.quotes, missing: [...stocks.missing, ...coins.missing], at: new Date(ctx.now()).toISOString() },
    200,
    ctx.origin,
  );
}
