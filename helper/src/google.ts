// Google Calendar for Kompas (spec section 6): the calendar list and events, read and edited with the
// caller's own one-time approval (a refresh token kept encrypted in KV, one per OneDrive).
import type { Env } from './env';
import { cors, json, type Ctx } from './http';

export interface GoogleTime {
  date?: string;
  dateTime?: string;
  timeZone?: string;
}
export interface GoogleEvent {
  id: string;
  calendarId: string;
  summary?: string;
  start: GoogleTime;
  end: GoogleTime;
  location?: string;
  description?: string;
  recurringEventId?: string;
  htmlLink?: string;
}
export type GoogleEventInput = Partial<Pick<GoogleEvent, 'summary' | 'start' | 'end' | 'location' | 'description'>>;

const API = 'https://www.googleapis.com/calendar/v3';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const ZONE = 'Europe/Prague';
const PAGE = '2500';

/** Why a call to Google failed: no approval, the approval is refused, the event is gone, or something else. */
class GoogleError extends Error {
  constructor(
    readonly kind: 'not-connected' | 'google-auth' | 'gone' | 'google',
    readonly status = 0,
  ) {
    super(kind);
  }
}

/** Prague's UTC offset at the start of `day` ("+01:00" in winter, "+02:00" in summer). */
export function pragueOffset(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  // 00:00 UTC is 01:00 or 02:00 in Prague, still before the 02:00/03:00 clock change: the midnight's offset.
  const name = new Intl.DateTimeFormat('en-GB', { timeZone: ZONE, timeZoneName: 'longOffset' })
    .formatToParts(new Date(Date.UTC(y, m - 1, d)))
    .find((p) => p.type === 'timeZoneName')!.value; // "GMT+01:00"
  return name === 'GMT' ? '+00:00' : name.slice(3);
}

const pragueMidnight = (day: string) => `${day}T00:00:00${pragueOffset(day)}`;

function addDays(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
const dayOf = (t: GoogleTime | undefined) => (t?.dateTime ?? t?.date ?? '').slice(0, 10);

/** The same times on another day, for an "All events" change of a series (its first day stays). */
function onDay(t: GoogleTime, day: string): GoogleTime {
  if (t.dateTime) return { ...t, dateTime: day + t.dateTime.slice(10) };
  return { ...t, date: day };
}

export function createGoogleRoute() {
  // access tokens live in ctx.access, per OneDrive id, so Disconnect and member removal can forget them
  async function accessToken(ctx: Ctx, env: Env): Promise<string> {
    const hit = ctx.access.get(ctx.driveId, ctx.now());
    if (hit) return hit;
    const state = await ctx.store.googleTokenState(ctx.driveId);
    if (typeof state !== 'object') return notConnected(ctx, state);
    const refresh = state.token;
    if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) throw new GoogleError('google-auth');
    let res: Response;
    try {
      res = await ctx.fetch(TOKEN_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: env.GOOGLE_CLIENT_ID,
          client_secret: env.GOOGLE_CLIENT_SECRET,
          refresh_token: refresh,
          grant_type: 'refresh_token',
        }).toString(),
      });
    } catch {
      throw new GoogleError('google-auth'); // network failure: not the approval's fault
    }
    if (!res.ok) {
      // Only invalid_grant means the approval is dead: forget it. invalid_client (a wrong client secret) or a 5xx
      // is the helper's or Google's trouble, so the approval stays.
      const refusal = (await res.json().catch(() => null)) as { error?: unknown } | null;
      if ((res.status === 400 || res.status === 401) && refusal?.error === 'invalid_grant') {
        ctx.access.forget(ctx.driveId);
        await ctx.store.deleteGoogleToken(ctx.driveId);
      }
      throw new GoogleError('google-auth');
    }
    // A 200 that is not JSON or has no access token is Google's trouble: the approval stays.
    const body = (await res.json().catch(() => null)) as { access_token?: unknown; expires_in: number } | null;
    if (typeof body?.access_token !== 'string') throw new GoogleError('google-auth');
    ctx.access.set(ctx.driveId, body.access_token, ctx.now() + body.expires_in * 1000 - 60_000);
    return body.access_token;
  }

  /**
   * No usable approval. Only one that exists but can not be read is deleted (so People says "Google not connected" too):
   * a 'missing' read may be stale KV right after Connect, and deleting then would destroy the fresh approval.
   */
  async function notConnected(ctx: Ctx, state: 'missing' | 'unreadable'): Promise<never> {
    if (state === 'unreadable') await ctx.store.deleteGoogleToken(ctx.driveId);
    throw new GoogleError('not-connected');
  }

  async function call<T>(ctx: Ctx, env: Env, path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
    const token = await accessToken(ctx, env);
    let res: Response;
    try {
      res = await ctx.fetch(API + path, {
        method: init.method ?? 'GET',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: init.body === undefined ? undefined : JSON.stringify(init.body),
      });
    } catch {
      throw new GoogleError('google'); // network failure
    }
    if (res.status === 401) {
      ctx.access.forget(ctx.driveId);
      // Disconnected in another isolate, which could not forget this isolate's access token: not connected.
      const state = await ctx.store.googleTokenState(ctx.driveId);
      if (typeof state !== 'object') return notConnected(ctx, state);
      throw new GoogleError('google-auth');
    }
    if (res.status === 404 || res.status === 410) throw new GoogleError('gone');
    if (!res.ok) throw new GoogleError('google', res.status);
    return (res.status === 204 ? {} : await res.json()) as T;
  }

  const eventPath = (cal: string, id: string) => `/calendars/${encodeURIComponent(cal)}/events/${encodeURIComponent(id)}`;

  async function listEvents(ctx: Ctx, env: Env, cal: string, from: string, to: string): Promise<GoogleEvent[]> {
    const out: GoogleEvent[] = [];
    let pageToken = '';
    do {
      const q = new URLSearchParams({
        timeMin: pragueMidnight(from),
        timeMax: pragueMidnight(to),
        singleEvents: 'true',
        orderBy: 'startTime',
        maxResults: PAGE,
      });
      if (pageToken) q.set('pageToken', pageToken);
      const page = await call<{ items?: Omit<GoogleEvent, 'calendarId'>[]; nextPageToken?: string }>(
        ctx,
        env,
        `/calendars/${encodeURIComponent(cal)}/events?${q}`,
      );
      out.push(...(page.items ?? []).map((e) => ({ ...e, calendarId: cal })));
      pageToken = page.nextPageToken ?? '';
    } while (pageToken);
    return out;
  }

  /** The series an event belongs to (itself when it does not repeat). */
  async function seriesId(ctx: Ctx, env: Env, cal: string, id: string): Promise<string> {
    const ev = await call<GoogleEvent>(ctx, env, eventPath(cal, id));
    return ev.recurringEventId ?? ev.id;
  }

  // A PATCH merges with what Google has: turning a timed event all-day (or back) must clear the other kind.
  const onlyKind = (t: GoogleEventInput['start']) =>
    t && (t.date ? { date: t.date, dateTime: null, timeZone: null } : { ...t, date: null });
  const patchBody = (e: GoogleEventInput) => ({
    ...e,
    ...(e.start ? { start: onlyKind(e.start) } : {}),
    ...(e.end ? { end: onlyKind(e.end) } : {}),
  });

  async function patch(ctx: Ctx, env: Env, cal: string, id: string, scope: string, input: GoogleEventInput): Promise<GoogleEvent> {
    if (scope !== 'all') return call(ctx, env, eventPath(cal, id), { method: 'PATCH', body: patchBody(input) });
    const target = await seriesId(ctx, env, cal, id);
    let body = input;
    if (input.start && input.end) {
      // New times for the whole series: keep the series' first day, move the times (and the length in days).
      const first = dayOf((await call<GoogleEvent>(ctx, env, eventPath(cal, target))).start);
      const span = daysBetween(dayOf(input.start), dayOf(input.end));
      body = { ...input, start: onDay(input.start, first), end: onDay(input.end, addDays(first, span)) };
    }
    return call(ctx, env, eventPath(cal, target), { method: 'PATCH', body: patchBody(body) });
  }

  async function series(ctx: Ctx, env: Env, cal: string, id: string): Promise<{ title: string; count: number | null }> {
    const target = await seriesId(ctx, env, cal, id);
    const master = await call<GoogleEvent>(ctx, env, eventPath(cal, target));
    const page = await call<{ items?: unknown[]; nextPageToken?: string }>(
      ctx,
      env,
      `${eventPath(cal, target)}/instances?maxResults=${PAGE}`,
    );
    return { title: master.summary ?? '', count: page.nextPageToken ? null : (page.items ?? []).length };
  }

  return async (ctx: Ctx, env: Env): Promise<Response | null> => {
    const { url, req, origin } = ctx;
    const parts = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);
    const method = req.method;
    try {
      if (parts[0] === 'calendars' && parts.length === 1 && method === 'GET') {
        const list = await call<{ items?: { id: string; summary?: string; backgroundColor?: string; primary?: boolean }[] }>(
          ctx,
          env,
          '/users/me/calendarList',
        );
        const calendars = (list.items ?? []).map((c) => ({
          id: c.id,
          name: c.summary ?? c.id,
          color: c.backgroundColor ?? '',
          primary: c.primary === true,
        }));
        return json({ calendars }, 200, origin);
      }
      if (parts[0] !== 'events') return null;

      if (parts.length === 1 && method === 'GET') {
        const from = url.searchParams.get('from') ?? '';
        const to = url.searchParams.get('to') ?? '';
        if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) return json({ error: 'bad-range' }, 400, origin);
        const cals = (url.searchParams.get('calendars') ?? '').split(',').filter(Boolean);
        const lists = await Promise.all((cals.length ? cals : ['primary']).map((c) => listEvents(ctx, env, c, from, to)));
        return json({ events: lists.flat() }, 200, origin);
      }
      if (parts.length === 1 && method === 'POST') {
        const body = (await req.json()) as { calendarId: string; event: GoogleEventInput };
        const created = await call<Omit<GoogleEvent, 'calendarId'>>(ctx, env, `/calendars/${encodeURIComponent(body.calendarId)}/events`, {
          method: 'POST',
          body: body.event,
        });
        return json({ event: { ...created, calendarId: body.calendarId } }, 200, origin);
      }
      if (parts.length === 3 && method === 'PATCH') {
        const body = (await req.json()) as { scope: 'this' | 'all'; event: GoogleEventInput };
        const changed = await patch(ctx, env, parts[1], parts[2], body.scope, body.event);
        return json({ event: { ...changed, calendarId: parts[1] } }, 200, origin);
      }
      if (parts.length === 3 && method === 'DELETE') {
        const target = url.searchParams.get('scope') === 'all' ? await seriesId(ctx, env, parts[1], parts[2]) : parts[2];
        await call(ctx, env, eventPath(parts[1], target), { method: 'DELETE' });
        return new Response(null, { status: 204, headers: cors(origin) });
      }
      if (parts.length === 4 && parts[3] === 'series' && method === 'GET') {
        return json(await series(ctx, env, parts[1], parts[2]), 200, origin);
      }
      return null;
    } catch (e) {
      if (!(e instanceof GoogleError)) throw e;
      if (e.kind === 'not-connected') return json({ error: 'google-not-connected' }, 409, origin);
      if (e.kind === 'gone') return json({ error: 'gone' }, 404, origin);
      if (e.kind === 'google-auth') return json({ error: 'google-auth' }, 502, origin);
      return json({ error: 'google', status: e.status }, 502, origin);
    }
  };
}
