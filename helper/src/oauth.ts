// Each person's Google Calendar approval (spec section 6). A signed-in member asks /google/connect for a Google URL;
// Google sends the browser back to /oauth/callback (no Kompas token there), which stores that person's refresh token
// encrypted in KV. The refresh token is never shown, logged or sent to Kompas.
import type { Env } from './env';
import { ALLOWED_ORIGINS, cors, json, type Ctx } from './http';
import { createStore, normalizeDrive } from './store';

const SCOPES = ['https://www.googleapis.com/auth/calendar.events', 'https://www.googleapis.com/auth/calendar.calendarlist.readonly'];
const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const REVOKE_URL = 'https://oauth2.googleapis.com/revoke';

const page = (body: string, status = 200) =>
  new Response(
    `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Kompas helper</title></head>` +
      `<body style="font-family: system-ui; max-width: 40rem; margin: 2rem auto; line-height: 1.5">${body}</body></html>`,
    {
      status,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer', // the address holds Google's one-time code
        'X-Frame-Options': 'DENY',
      },
    },
  );

const EXPIRED = '<h1>This link has expired</h1><p>Start again from Kompas Settings.</p>';
const NO_SCOPE = '<h1>Calendar access was not granted</h1><p>Approve both calendar permissions. Start again from Kompas Settings.</p>';
const PRODUCTION = 'https://samuell129.github.io';
/** Links back to the Kompas that started Connect (the dev server too), or the published one. */
const done = (origin: string | null) =>
  `<h1>Google Calendar connected</h1><p><a href="${origin ?? PRODUCTION}/kompas/">Go back to Kompas</a></p>`;
const NOT_SET_UP = '<h1>The helper is not set up</h1>';
const REFUSED =
  '<h1>Google refused the helper</h1>' +
  '<p>Check the Google client id and secret in the setup guide, then start again from Kompas Settings.</p>';
const UNREACHABLE = '<h1>Google could not be reached</h1><p>Start again from Kompas Settings.</p>';

const ENTITY: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escape = (s: string) => s.replace(/[&<>"']/g, (c) => ENTITY[c]);

/**
 * Asked before the approval is used. The link to Google can be passed on: without this page, a member could
 * send theirs to someone else and so get that person's calendar into their own Kompas.
 */
const ask = (who: string, state: string, code: string) =>
  `<h1>Connect your Google Calendar?</h1><p>It will show in the Kompas of <b>${escape(who)}</b>.</p>` +
  `<form method="post" action="/oauth/confirm"><input type="hidden" name="state" value="${escape(state)}">` +
  `<input type="hidden" name="code" value="${escape(code)}">` +
  `<button style="font: inherit; padding: 12px 20px">Connect</button></form>` +
  `<p>If that isn't you, or someone sent you this link, close this page.</p>`;

/** Tells Google to drop a refresh token. Best effort: a refusal or a network error is ignored. */
export async function revokeGoogle(fetchFn: typeof fetch, refresh: string): Promise<void> {
  try {
    await fetchFn(REVOKE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ token: refresh }).toString(),
    });
  } catch {
    // the caller deletes its copy anyway
  }
}

/** Answers /oauth/* before any Kompas token check: /oauth/callback (from Google) and /oauth/confirm (its page). Null for any other path. */
export async function oauthRoute(req: Request, env: Env, fetchFn: typeof fetch): Promise<Response | null> {
  const url = new URL(req.url);
  if (!url.pathname.startsWith('/oauth/')) return null;
  const callback = url.pathname === '/oauth/callback' && req.method === 'GET';
  if (!callback && !(url.pathname === '/oauth/confirm' && req.method === 'POST')) return new Response('Not found', { status: 404 });

  const { OWNER_DRIVE_ID, KOMPAS, TOKEN_KEY, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET } = env;
  if (!OWNER_DRIVE_ID || !KOMPAS || !TOKEN_KEY || !GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET) return page(NOT_SET_UP, 400);
  const store = createStore(KOMPAS, TOKEN_KEY);

  const given = callback ? url.searchParams : new URLSearchParams(await req.text());
  const state = given.get('state');
  const code = given.get('code');
  // The page's state is a new one, kept under its own name: the first can't be used to skip the page.
  const started = state ? await store.takeConnect(callback ? state : `ok-${state}`) : null;
  if (!started) return page(EXPIRED, 400);
  const { drive, origin } = started;
  // The person cancelled at Google (?error=access_denied) or Google sent no code.
  if (given.has('error') || !code) return page(NO_SCOPE, 400);
  if (callback) {
    const owner = drive === normalizeDrive(OWNER_DRIVE_ID);
    const member = owner ? null : await store.member(drive);
    if (!owner && !member) return page(EXPIRED, 400);
    const next = randomState();
    await store.putConnect(`ok-${next}`, drive, origin ?? undefined);
    return page(ask(owner ? 'the owner of this helper' : member!.name, next, code));
  }

  let res: Response;
  try {
    res = await fetchFn(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: GOOGLE_CLIENT_ID,
        client_secret: GOOGLE_CLIENT_SECRET,
        redirect_uri: `${url.origin}/oauth/callback`,
        grant_type: 'authorization_code',
      }).toString(),
    });
  } catch {
    return page(UNREACHABLE, 502);
  }
  // A refused exchange is the helper's setup (e.g. a wrong client secret), not the person's choice.
  if (!res.ok) return page(REFUSED, 502);
  const body = (await res.json().catch(() => ({}))) as { refresh_token?: string; scope?: string };
  const granted = (body.scope ?? '').split(' ');
  if (!SCOPES.every((s) => granted.includes(s))) return page(NO_SCOPE, 400);
  // Both permissions granted but no refresh token: Google did not answer an offline request as it should.
  if (!body.refresh_token) return page(REFUSED, 502);

  // Removed from the list while Google was asking: drop the new approval instead of keeping it unseen.
  if (drive !== normalizeDrive(OWNER_DRIVE_ID) && !(await store.member(drive))) {
    await revokeGoogle(fetchFn, body.refresh_token);
    return page(EXPIRED, 400);
  }
  await store.setGoogleToken(drive, body.refresh_token);
  return page(done(origin && ALLOWED_ORIGINS.includes(origin) ? origin : null));
}

function randomState(): string {
  return [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** The member routes: start and end a person's Google approval. */
export function createConnectRoute() {
  return async (ctx: Ctx, env: Env): Promise<Response | null> => {
    const { req, url, origin, store } = ctx;
    if (req.method !== 'POST') return null;

    if (url.pathname === '/google/connect') {
      if (!env.GOOGLE_CLIENT_ID) return json({ error: 'not-set-up' }, 403, origin);
      const state = randomState();
      await store.putConnect(state, ctx.driveId, origin && ALLOWED_ORIGINS.includes(origin) ? origin : undefined);
      const to = new URL(AUTH_URL);
      to.search = new URLSearchParams({
        client_id: env.GOOGLE_CLIENT_ID,
        redirect_uri: `${url.origin}/oauth/callback`,
        response_type: 'code',
        access_type: 'offline',
        prompt: 'consent',
        scope: SCOPES.join(' '),
        state,
      }).toString();
      return json({ url: to.toString() }, 200, origin);
    }

    if (url.pathname === '/google/disconnect') {
      const refresh = await store.googleToken(ctx.driveId);
      if (refresh) await revokeGoogle(ctx.fetch, refresh);
      await store.deleteGoogleToken(ctx.driveId);
      ctx.access.forget(ctx.driveId);
      return new Response(null, { status: 204, headers: cors(origin) });
    }
    return null;
  };
}
