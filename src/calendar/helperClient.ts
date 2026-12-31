// Talks to the calendar helper (helper/, spec section 6) with the Microsoft token, so the helper can
// check who is asking. Every failure becomes a HelperError with a kind the screens can explain.
import type { GoogleEvent, GoogleEventInput } from './event';

export type HelperErrorKind =
  | 'not-set-up'
  | 'signed-out'
  | 'offline'
  | 'google-auth'
  | 'not-member'
  | 'google-not-connected'
  | 'gone'
  | 'failed'
  | 'not-calendar' // an iCal address that is not a calendar
  | 'unreachable' // an iCal address that could not be fetched
  | 'too-large' // an iCal file over the helper's 5 MB
  | 'owner' // the invite list: that id is the owner's own
  | 'bad-member'; // the invite list: a bad id, or a name empty or over 60 characters

export class HelperError extends Error {
  constructor(readonly kind: HelperErrorKind) {
    super(kind);
    this.name = 'HelperError';
    Object.setPrototypeOf(this, HelperError.prototype);
  }
}

export interface HelperCalendar {
  id: string;
  name: string;
  color: string;
  primary: boolean;
}

export interface HelperMember {
  driveId: string;
  name: string;
  addedAt: number; // ms since 1970, as the helper stores it
  googleConnected: boolean;
  owner: boolean;
}

export interface HelperClient {
  calendars(): Promise<HelperCalendar[]>;
  events(from: string, to: string, calendarIds: string[]): Promise<GoogleEvent[]>;
  create(calendarId: string, e: GoogleEventInput): Promise<GoogleEvent>;
  update(calendarId: string, id: string, scope: 'this' | 'all', e: GoogleEventInput): Promise<void>;
  remove(calendarId: string, id: string, scope: 'this' | 'all'): Promise<void>;
  series(calendarId: string, id: string): Promise<{ title: string; count: number | null }>;
  verse(version: string): Promise<string>;
  /** `setUp` false: the helper is missing a secret or its storage (the id is still this person's). */
  whoami(): Promise<{ driveId: string; role: 'owner' | 'member' | 'not-member'; setUp: boolean }>;
  /** The address to send this person to so Google can ask for their approval. */
  connectGoogle(): Promise<string>;
  disconnectGoogle(): Promise<void>;
  members(): Promise<HelperMember[]>;
  addMember(driveId: string, name: string): Promise<void>;
  removeMember(driveId: string): Promise<void>;
  /** An iCal address's text, fetched by the helper (the address goes in the body, never a URL). */
  ical(url: string): Promise<string>;
  /** Today's prices in Kč: Yahoo symbols and CoinGecko ids (Money, Stage 8). */
  prices(stocks: string[], crypto: string[]): Promise<HelperPrices>;
  /** The key a device subscribes to reminders with, and how the last message sent went (the push service's answer). */
  reminders(): Promise<{ key: string; last: { at: number; status: number } | null; waiting: number }>;
  /** The whole list of what to send and when; it takes the place of the one before. */
  setReminders(items: { at: number; to: string; body: string }[]): Promise<void>;
  /** Sends one locked message (reminders/webPush.ts) to a device's push address in ten seconds. */
  testReminder(to: string, body: string): Promise<void>;
}

export interface HelperQuote {
  price: number;
  currency: string;
  priceKc: number;
  change: number;
  name?: string;
}
export interface HelperPrices {
  stocks: Record<string, HelperQuote>;
  crypto: Record<string, HelperQuote>;
  missing: string[];
  at: string;
}

const enc = encodeURIComponent;

export function createHelperClient(
  baseUrl: string,
  getToken: (force?: boolean) => Promise<string>,
  fetchFn: typeof fetch = (input, init) => fetch(input, init),
): HelperClient {
  async function send(token: string, path: string, method: string, body?: unknown): Promise<Response> {
    try {
      return await fetchFn(baseUrl + path, {
        method,
        headers: { Authorization: `Bearer ${token}`, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new HelperError('offline');
    }
  }

  async function request<T>(path: string, method = 'GET', body?: unknown, raw = false): Promise<T> {
    if (!baseUrl) throw new HelperError('not-set-up');
    let token: string;
    try {
      token = await getToken();
    } catch {
      throw new HelperError('signed-out');
    }
    let res = await send(token, path, method, body);
    if (res.status === 401) {
      // The Microsoft token may have just expired: one fresh token, one retry.
      try {
        token = await getToken(true);
      } catch {
        throw new HelperError('signed-out');
      }
      res = await send(token, path, method, body);
      // Refused twice: the Microsoft sign-in itself no longer works (another account is a 403).
      if (res.status === 401) throw new HelperError('signed-out');
    }
    if (res.status === 204) return undefined as T;
    if (raw && res.ok) {
      // The helper streams an iCal file through; a stream cut short (over 5 MB, or the connection) fails here.
      try {
        return (await res.text()) as T;
      } catch {
        throw new HelperError('unreachable');
      }
    }
    const data = (await res.json().catch(() => ({}))) as { error?: string; reason?: string };
    if (res.ok) return data as T;
    if (data.error === 'google-auth') throw new HelperError('google-auth');
    if (data.error === 'gone') throw new HelperError('gone');
    if (data.error === 'not-set-up') throw new HelperError('not-set-up');
    if (data.error === 'google-not-connected') throw new HelperError('google-not-connected');
    if (data.error === 'owner-only') throw new HelperError('failed');
    if (res.status === 400 && data.error === 'owner') throw new HelperError('owner');
    if (res.status === 400 && data.error === 'bad-member') throw new HelperError('bad-member');
    if (data.error === 'ical') {
      throw new HelperError(data.reason === 'not-calendar' ? 'not-calendar' : data.reason === 'too-large' ? 'too-large' : 'unreachable');
    }
    if (res.status === 403) throw new HelperError('not-member');
    throw new HelperError('failed');
  }

  return {
    calendars: async () => (await request<{ calendars: HelperCalendar[] }>('/calendars')).calendars,
    events: async (from, to, ids) =>
      (await request<{ events: GoogleEvent[] }>(`/events?from=${from}&to=${to}&calendars=${enc(ids.join(','))}`)).events,
    create: async (calendarId, event) => (await request<{ event: GoogleEvent }>('/events', 'POST', { calendarId, event })).event,
    update: async (cal, id, scope, event) => {
      await request(`/events/${enc(cal)}/${enc(id)}`, 'PATCH', { scope, event });
    },
    remove: async (cal, id, scope) => {
      await request(`/events/${enc(cal)}/${enc(id)}?scope=${scope}`, 'DELETE');
    },
    series: (cal, id) => request(`/events/${enc(cal)}/${enc(id)}/series`),
    verse: async (version) => (await request<{ verse: string }>(`/verse?version=${enc(version)}`)).verse,
    prices: async (stocks, crypto) => {
      const r = await request<Partial<HelperPrices>>(`/prices?stocks=${enc(stocks.join(','))}&crypto=${enc(crypto.join(','))}`);
      // An older helper without the route answers 404 (failed); a helper that answers oddly gives nothing.
      return { stocks: r.stocks ?? {}, crypto: r.crypto ?? {}, missing: r.missing ?? [], at: r.at ?? '' };
    },
    whoami: () => request('/whoami'),
    connectGoogle: async () => (await request<{ url: string }>('/google/connect', 'POST')).url,
    disconnectGoogle: async () => {
      await request('/google/disconnect', 'POST');
    },
    members: async () => (await request<{ members: HelperMember[] }>('/members')).members,
    addMember: async (driveId, name) => {
      await request(`/members/${enc(driveId)}`, 'PUT', { name });
    },
    removeMember: async (driveId) => {
      await request(`/members/${enc(driveId)}`, 'DELETE');
    },
    reminders: () => request('/reminders'),
    setReminders: (items) => request('/reminders', 'PUT', { items }),
    testReminder: (to, body) => request('/reminders/test', 'POST', { to, body }),
    ical: (url) => request<string>('/ical', 'POST', { url }, true),
  };
}
