// Today's prices for the stocks and coins held, asked from the helper (Stage 8). The last answer is kept
// on this device (deviceStorage), so the Money page shows prices at once and says how old they are;
// they are asked again when older than 15 minutes, or with Update prices. Prices never go into the files.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useEventsActions } from '../calendar/EventsProvider';
import { deviceStorage } from '../ui/deviceStorage';
import type { Quote } from './moneyModel';

const KEY = 'kompas.money.prices';
const FRESH = 15 * 60 * 1000;

interface Saved {
  stocks: Record<string, Quote>;
  crypto: Record<string, Quote>;
  missing: string[];
  at: string;
}
function load(): Saved {
  try {
    const v = JSON.parse(deviceStorage.get(KEY) ?? '') as Saved;
    if (v && typeof v === 'object' && v.stocks && v.crypto) return { ...v, missing: v.missing ?? [] };
  } catch {
    // nothing saved yet
  }
  return { stocks: {}, crypto: {}, missing: [], at: '' };
}

export type PriceStatus = 'idle' | 'loading' | 'error' | 'no-helper';

export function usePrices(stocks: string[], crypto: string[]) {
  const { client } = useEventsActions();
  const [saved, setSaved] = useState(load);
  const [status, setStatus] = useState<PriceStatus>('idle');
  const key = `${[...stocks].sort().join(',')}|${[...crypto].sort().join(',')}`;

  const refresh = useCallback(async () => {
    if (!client) return;
    const [s, c] = key.split('|').map((x) => x.split(',').filter(Boolean));
    if (!s.length && !c.length) return;
    setStatus('loading');
    try {
      const r = await client.prices(s, c);
      // Keep earlier prices of a symbol this answer missed: an old price beats none.
      const next: Saved = (() => {
        const prev = load();
        return {
          stocks: { ...prev.stocks, ...r.stocks },
          crypto: { ...prev.crypto, ...r.crypto },
          missing: r.missing,
          at: r.at || new Date().toISOString(),
        };
      })();
      deviceStorage.set(KEY, JSON.stringify(next));
      setSaved(next);
      setStatus('idle');
    } catch {
      setStatus('error');
    }
  }, [client, key]);

  useEffect(() => {
    const age = saved.at ? Date.now() - new Date(saved.at).getTime() : Infinity;
    const have = key.split('|').some((x) => x);
    // After this render: the request's own "loading" must not be set inside the effect.
    // A stock just added is asked at once; one the last answer had no price for waits its turn.
    const known = (list: string, quotes: Record<string, Quote>) =>
      list.split(',').every((x) => !x || x in quotes || saved.missing.includes(x));
    const [s, c] = key.split('|');
    const added = !known(s, saved.stocks) || !known(c, saved.crypto);
    if (have && (added || age > FRESH)) void Promise.resolve().then(refresh);
    // asked when the symbols change, not on every new answer
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refresh]);

  const shown: PriceStatus = client ? status : 'no-helper';
  return useMemo(
    () => ({ stocks: saved.stocks, crypto: saved.crypto, missing: saved.missing, at: saved.at, status: shown, refresh }),
    [saved, shown, refresh],
  );
}
export type Prices = ReturnType<typeof usePrices>;

/** "prices 08:30", "prices 16 Dec", or "no prices yet". */
export function pricesAge(at: string, now = new Date()): string {
  if (!at) return 'no prices yet';
  const d = new Date(at);
  const sameDay = d.toDateString() === now.toDateString();
  return sameDay
    ? `prices ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
    : `prices ${d.getDate()} ${d.toLocaleString('en', { month: 'short' })}`;
}
