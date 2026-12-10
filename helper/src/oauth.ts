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
    { status, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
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

/** Answers /oauth/* before any Kompas token check: only /oauth/callback exists. Null for any other path. */
export async function oauthRoute(req: Request, env: Env, fetchFn: typeof fetch): Promise<Response | null> {
  const url = new URL(req.url);
  if (!url.pathname.startsWith('/oauth/')) return null;
  if (url.pathname !== '/oauth/callback' || req.method !== 'GET') return new Response('Not found', { status: 404 });

  const { OWNER_DRIVE_ID, KOMPAS, TOKEN_KEY, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET } = env;
  if (!OWNER_DRIVE_ID || !KOMPAS || !TOKEN_KEY || !GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET) return page(NOT_SET_UP, 400);
  const store = createStore(KOMPAS, TOKEN_KEY);

  const state = url.searchParams.get('state');
  const code = url.searchParams.get('code');
  const started = state ? await store.takeConnect(state) : null;
  if (!started) return page(EXPIRED, 400);
  const { drive, origin } = started;
  // The person cancelled at Google (?error=access_denied) or Google sent no code.
  if (url.searchParams.has('error') || !code) return page(NO_SCOPE, 400);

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
