// The owner's one-time Google approval (spec section 6). /oauth/start sends the owner to Google;
// /oauth/callback shows the refresh token once, to be stored with wrangler as a Worker secret.
// Both close for good once GOOGLE_REFRESH_TOKEN is set, so nobody else can use them.
import type { Env } from './env';

const SCOPES = ['https://www.googleapis.com/auth/calendar.events', 'https://www.googleapis.com/auth/calendar.calendarlist.readonly'];

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const page = (body: string, status = 200) =>
  new Response(
    `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Kompas helper</title></head>` +
      `<body style="font-family: system-ui; max-width: 40rem; margin: 2rem auto; line-height: 1.5">${body}</body></html>`,
    { status, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
  );

/** Answers /oauth/start and /oauth/callback; null for any other path. */
export async function oauthRoute(req: Request, env: Env, fetchFn: typeof fetch): Promise<Response | null> {
  const url = new URL(req.url);
  if (!url.pathname.startsWith('/oauth/')) return null;
  if (env.GOOGLE_REFRESH_TOKEN) return new Response('Not found', { status: 404 });
  const redirect = `${url.origin}/oauth/callback`;

  if (url.pathname === '/oauth/start') {
    if (!env.GOOGLE_CLIENT_ID) return page('<p>Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET first (setup guide, step 4).</p>', 400);
    const to = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    to.search = new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID,
      redirect_uri: redirect,
      response_type: 'code',
      access_type: 'offline',
      prompt: 'consent',
      scope: SCOPES.join(' '),
    }).toString();
    return Response.redirect(to.toString(), 302);
  }

  if (url.pathname === '/oauth/callback') {
    const code = url.searchParams.get('code');
    if (!code || !env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET)
      return page('<p>Google did not send a code. Start again at /oauth/start.</p>', 400);
    const res = await fetchFn('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        redirect_uri: redirect,
        grant_type: 'authorization_code',
      }).toString(),
    });
    const body = (await res.json()) as { refresh_token?: string };
    if (!res.ok || !body.refresh_token) return page('<p>Google gave no refresh token. Start again at /oauth/start.</p>', 502);
    return page(
      `<h1>Google access approved</h1>` +
        `<p>In the <code>helper</code> folder run:</p><pre>npx wrangler@4 secret put GOOGLE_REFRESH_TOKEN</pre>` +
        `<p>and paste this when it asks. It is shown only now; keep it private.</p>` +
        `<pre style="white-space: pre-wrap; word-break: break-all; background: #eee; padding: 1rem">${escape(body.refresh_token)}</pre>`,
    );
  }
  return new Response('Not found', { status: 404 });
}
