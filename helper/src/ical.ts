// iCal calendars (spec 2026-12-10): fetches an iCal address for Kompas, which can not fetch it from the
// browser (no CORS). The address comes in the POST body and never goes into a log or an answer: a secret
// address works like a password. The app parses the text itself (the Worker's CPU time is short).
import type { Env } from './env';
import { json, type Ctx } from './http';

const MAX_BYTES = 5_000_000;
const MAX_HOPS = 5;
const TIMEOUT_MS = 10_000;

class Unreachable extends Error {}

const httpsUrl = (v: unknown): URL | null => {
  if (typeof v !== 'string') return null;
  try {
    const u = new URL(v);
    return u.protocol === 'https:' ? u : null;
  } catch {
    return null;
  }
};

async function fetchCalendar(start: URL, fetchFn: typeof fetch): Promise<string> {
  let url = start;
  for (let hop = 0; hop <= MAX_HOPS; hop++) {
    const res = await fetchFn(url.toString(), { redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (res.status >= 300 && res.status < 400) {
      const next = httpsUrl(res.headers.get('Location') ? new URL(res.headers.get('Location')!, url).toString() : null);
      if (!next) throw new Unreachable();
      url = next;
      continue;
    }
    if (!res.ok) throw new Unreachable();
    if (Number(res.headers.get('Content-Length') ?? 0) > MAX_BYTES) throw new Unreachable();
    const text = await res.text();
    if (text.length > MAX_BYTES) throw new Unreachable();
    return text;
  }
  throw new Unreachable(); // too many redirects
}

export async function icalRoute(ctx: Ctx, _env: Env): Promise<Response | null> {
  if (ctx.url.pathname !== '/ical' || ctx.req.method !== 'POST') return null;
  const body = (await ctx.req.json().catch(() => null)) as { url?: unknown } | null;
  const url = httpsUrl(body?.url);
  if (!url) return json({ error: 'bad-url' }, 400, ctx.origin);

  let text: string;
  try {
    text = await fetchCalendar(url, ctx.fetch);
  } catch {
    // Whatever went wrong, the answer names no address and nothing is logged.
    return json({ error: 'ical', reason: 'unreachable' }, 502, ctx.origin);
  }
  if (!text.trimStart().startsWith('BEGIN:VCALENDAR')) return json({ error: 'ical', reason: 'not-calendar' }, 502, ctx.origin);
  return json({ ics: text }, 200, ctx.origin);
}
