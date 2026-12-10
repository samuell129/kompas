// iCal calendars (spec 2026-12-10): fetches an iCal address for Kompas, which can not fetch it from the
// browser (no CORS). The address comes in the POST body and never goes into a log or an answer: a secret
// address works like a password. The file is passed through as it comes; the app parses it (the
// Worker's CPU time is short).
import type { Env } from './env';
import { cors, json, type Ctx } from './http';

const MAX_BYTES = 5_000_000;
const MAX_HOPS = 5;
const TIMEOUT_MS = 10_000;

class Unreachable extends Error {}
class TooLarge extends Error {}

const httpsUrl = (v: unknown): URL | null => {
  if (typeof v !== 'string') return null;
  try {
    const u = new URL(v);
    return u.protocol === 'https:' ? u : null;
  } catch {
    return null;
  }
};

async function fetchCalendar(start: URL, fetchFn: typeof fetch): Promise<Response> {
  let url = start;
  for (let hop = 0; hop <= MAX_HOPS; hop++) {
    const res = await fetchFn(url.toString(), { redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('Location');
      const next = httpsUrl(location ? new URL(location, url).toString() : null);
      if (!next) throw new Unreachable();
      url = next;
      continue;
    }
    if (!res.ok || !res.body) throw new Unreachable();
    if (Number(res.headers.get('Content-Length') ?? 0) > MAX_BYTES) throw new TooLarge();
    return res;
  }
  throw new Unreachable(); // too many redirects
}

/**
 * The file passed through untouched (final review #4: decoding and re-encoding a large file as JSON costs
 * more CPU time than the Worker has). The first chunk shows whether it is a calendar; past 5 MB the stream
 * is cut, which the app reads as unreachable.
 */
async function passThrough(res: Response): Promise<ReadableStream<Uint8Array> | 'not-calendar'> {
  const reader = res.body!.getReader();
  const head: Uint8Array[] = [];
  let seen = '';
  const decoder = new TextDecoder();
  while (seen.trimStart().length < 15) {
    const { done, value } = await reader.read();
    if (done) break;
    head.push(value);
    seen += decoder.decode(value, { stream: true });
  }
  if (!seen.trimStart().startsWith('BEGIN:VCALENDAR')) {
    void reader.cancel();
    return 'not-calendar';
  }
  let bytes = 0;
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of head) {
        bytes += chunk.byteLength;
        controller.enqueue(chunk);
      }
      if (bytes > MAX_BYTES) controller.error(new TooLarge());
    },
    async pull(controller) {
      const { done, value } = await reader.read();
      if (done) return controller.close();
      bytes += value.byteLength;
      if (bytes > MAX_BYTES) {
        void reader.cancel();
        return controller.error(new TooLarge());
      }
      controller.enqueue(value);
    },
    cancel: () => reader.cancel(),
  });
}

export async function icalRoute(ctx: Ctx, _env: Env): Promise<Response | null> {
  if (ctx.url.pathname !== '/ical' || ctx.req.method !== 'POST') return null;
  const body = (await ctx.req.json().catch(() => null)) as { url?: unknown } | null;
  const url = httpsUrl(body?.url);
  if (!url) return json({ error: 'bad-url' }, 400, ctx.origin);

  let stream: ReadableStream<Uint8Array> | 'not-calendar';
  try {
    stream = await passThrough(await fetchCalendar(url, ctx.fetch));
  } catch (e) {
    // Whatever went wrong, the answer names no address and nothing is logged.
    return json({ error: 'ical', reason: e instanceof TooLarge ? 'too-large' : 'unreachable' }, 502, ctx.origin);
  }
  if (stream === 'not-calendar') return json({ error: 'ical', reason: 'not-calendar' }, 502, ctx.origin);
  return new Response(stream, { status: 200, headers: { 'Content-Type': 'text/calendar; charset=utf-8', ...cors(ctx.origin) } });
}
