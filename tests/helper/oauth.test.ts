/** @jest-environment node */
import type { Env } from '../../helper/src/env';
import { createHandler } from '../../helper/src/index';
import { createConnectRoute } from '../../helper/src/oauth';
import { createStore } from '../../helper/src/store';
import { fakeFetch, graph, type Route } from './fakeFetch';
import { fakeKv, TEST_TOKEN_KEY } from './fakeKv';

const BASE = 'https://kompas-helper.example.workers.dev';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const REVOKE_URL = 'https://oauth2.googleapis.com/revoke';
const EVENTS = 'https://www.googleapis.com/auth/calendar.events';
const LIST = 'https://www.googleapis.com/auth/calendar.calendarlist.readonly';

function newEnv(): Env & { KOMPAS: ReturnType<typeof fakeKv> } {
  return { OWNER_DRIVE_ID: 'd1', KOMPAS: fakeKv(), TOKEN_KEY: TEST_TOKEN_KEY, GOOGLE_CLIENT_ID: 'cid', GOOGLE_CLIENT_SECRET: 'secret' };
}
const store = (env: Env) => createStore(env.KOMPAS!, TEST_TOKEN_KEY);

function setup(env: Env, ...routes: Route[]) {
  const f = fakeFetch(graph, ...routes);
  const handler = createHandler({ fetch: f, now: () => 0, routes: [createConnectRoute()] });
  const post = (path: string, drive = 'd2', origin?: string) =>
    handler(
      new Request(BASE + path, {
        method: 'POST',
        headers: { Authorization: `Bearer good-${drive}`, ...(origin ? { Origin: origin } : {}) },
      }),
      env,
    );
  const visit = (path: string) => handler(new Request(BASE + path), env);
  const confirm = (html: string) => {
    const field = (n: string) => new RegExp(`name="${n}" value="([^"]*)"`).exec(html)?.[1] ?? '';
    return handler(
      new Request(`${BASE}/oauth/confirm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ state: field('state'), code: field('code') }).toString(),
      }),
      env,
    );
  };
  /** Back from Google, then "Connect" on the page that asks; a page that doesn't ask is returned as it is. */
  const get = async (path: string) => {
    const res = await visit(path);
    const html = await res.clone().text();
    return html.includes('action="/oauth/confirm"') ? confirm(html) : res;
  };
  return { f, post, get, visit, confirm };
}

const tokenReply =
  (scope: string): Route =>
  (url) =>
    url === TOKEN_URL ? { body: { refresh_token: 'R2', access_token: 'AT', scope } } : undefined;
const tokenCalls = (f: ReturnType<typeof fakeFetch>) => f.calls.filter((c) => c.url === TOKEN_URL);

async function started(env: Env, ...routes: Route[]) {
  return startedFrom(undefined, env, ...routes);
}
async function startedFrom(origin: string | undefined, env: Env, ...routes: Route[]) {
  await store(env).addMember('d2', 'Friend', 1);
  const s = setup(env, ...routes);
  const res = await s.post('/google/connect', 'd2', origin);
  const { url } = (await res.json()) as { url: string };
  return { ...s, res, url: new URL(url) };
}

test('connect gives a Google URL with both scopes and remembers the state for the member', async () => {
  const env = newEnv();
  const { res, url } = await started(env);
  expect(res.status).toBe(200);
  expect(url.origin + url.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
  expect(url.searchParams.get('client_id')).toBe('cid');
  expect(url.searchParams.get('redirect_uri')).toBe(BASE + '/oauth/callback');
  expect(url.searchParams.get('response_type')).toBe('code');
  expect(url.searchParams.get('access_type')).toBe('offline');
  expect(url.searchParams.get('prompt')).toBe('consent');
  expect(url.searchParams.get('scope')).toBe(`${EVENTS} ${LIST}`);
  const state = url.searchParams.get('state')!;
  expect(state).toMatch(/^[0-9a-f]{64}$/);
  expect((env.KOMPAS as ReturnType<typeof fakeKv>).data.get(`connect:${state}`)).toContain('d2');
  expect((env.KOMPAS as ReturnType<typeof fakeKv>).ttl.get(`connect:${state}`)).toBe(600);
});

test('connect without a Google client id is refused', async () => {
  const env = { ...newEnv(), GOOGLE_CLIENT_ID: undefined };
  await store(env).addMember('d2', 'Friend', 1);
  const res = await setup(env).post('/google/connect');
  expect(res.status).toBe(403);
  expect(await res.json()).toEqual({ error: 'not-set-up' });
});

test('callback stores the approval for the member, never shows it, and works once', async () => {
  const env = newEnv();
  const { f, get, url } = await started(env, tokenReply(`${EVENTS} ${LIST}`));
  const state = url.searchParams.get('state')!;
  const res = await get(`/oauth/callback?code=CODE&state=${state}`);
  expect(res.status).toBe(200);
  expect(res.headers.get('Content-Type')).toContain('text/html');
  const html = await res.text();
  expect(html).toContain('<h1>Google Calendar connected</h1>');
  expect(html).toContain('<a href="https://samuell129.github.io/kompas/">Go back to Kompas</a>');
  expect(html).not.toContain('R2');
  expect(await store(env).googleToken('d2')).toBe('R2');
  const form = new URLSearchParams(tokenCalls(f)[0].body);
  expect(form.get('grant_type')).toBe('authorization_code');
  expect(form.get('code')).toBe('CODE');
  expect(form.get('redirect_uri')).toBe(BASE + '/oauth/callback');

  const again = await get(`/oauth/callback?code=CODE&state=${state}`);
  expect(again.status).toBe(400);
  expect(await again.text()).toContain('<h1>This link has expired</h1><p>Start again from Kompas Settings.</p>');
  expect(tokenCalls(f)).toHaveLength(1);
});

test('callback for a member removed meanwhile revokes the new approval, stores nothing, and says expired', async () => {
  const env = newEnv();
  const { f, visit, confirm, url } = await started(env, tokenReply(`${EVENTS} ${LIST}`), (u) =>
    u === REVOKE_URL ? { body: {} } : undefined,
  );
  const asked = await (await visit(`/oauth/callback?code=CODE&state=${url.searchParams.get('state')}`)).text();
  await store(env).removeMember('d2');
  const res = await confirm(asked);
  expect(res.status).toBe(400);
  expect(await res.text()).toContain('<h1>This link has expired</h1>');
  expect(await store(env).googleToken('d2')).toBeNull();
  const revoke = f.calls.find((c) => c.url === REVOKE_URL)!;
  expect(new URLSearchParams(revoke.body).get('token')).toBe('R2');
});

test('callback for the owner stores the approval (OWNER_DRIVE_ID in any case)', async () => {
  const env = { ...newEnv(), OWNER_DRIVE_ID: ' D1 ' };
  const { get, post } = setup(env, tokenReply(`${EVENTS} ${LIST}`));
  const { url } = (await (await post('/google/connect', 'd1')).json()) as { url: string };
  const res = await get(`/oauth/callback?code=CODE&state=${new URL(url).searchParams.get('state')}`);
  expect(res.status).toBe(200);
  expect(await store(env).googleToken('d1')).toBe('R2');
});

test('callback with only one scope stores nothing', async () => {
  const env = newEnv();
  const { get, url } = await started(env, tokenReply(EVENTS));
  const res = await get(`/oauth/callback?code=CODE&state=${url.searchParams.get('state')}`);
  expect(res.status).toBe(400);
  expect(await res.text()).toContain(
    '<h1>Calendar access was not granted</h1><p>Approve both calendar permissions. Start again from Kompas Settings.</p>',
  );
  expect(await store(env).googleToken('d2')).toBeNull();
});

describe('callback pages when something goes wrong', () => {
  const NOT_GRANTED = '<h1>Calendar access was not granted</h1>';
  const stateOf = (url: URL) => url.searchParams.get('state')!;

  test('cancelling at Google (error=access_denied with a valid state) → not granted, Google not asked', async () => {
    const env = newEnv();
    const { f, get, url } = await started(env, tokenReply(`${EVENTS} ${LIST}`));
    const res = await get(`/oauth/callback?error=access_denied&state=${stateOf(url)}`);
    expect(res.status).toBe(400);
    expect(await res.text()).toContain(NOT_GRANTED);
    expect(tokenCalls(f)).toHaveLength(0);
  });

  test('a valid state without a code → not granted', async () => {
    const env = newEnv();
    const { get, url } = await started(env);
    expect(await (await get(`/oauth/callback?state=${stateOf(url)}`)).text()).toContain(NOT_GRANTED);
  });

  test('a missing state stays expired', async () => {
    const { get } = setup(newEnv());
    expect(await (await get('/oauth/callback?error=access_denied')).text()).toContain('<h1>This link has expired</h1>');
  });

  test('Google refusing the code exchange (e.g. a wrong client secret) → 502 "Google refused the helper"', async () => {
    const env = newEnv();
    const { get, url } = await started(env, (u) => (u === TOKEN_URL ? { status: 401, body: { error: 'invalid_client' } } : undefined));
    const res = await get(`/oauth/callback?code=CODE&state=${stateOf(url)}`);
    expect(res.status).toBe(502);
    expect(await res.text()).toContain(
      '<h1>Google refused the helper</h1>' +
        '<p>Check the Google client id and secret in the setup guide, then start again from Kompas Settings.</p>',
    );
    expect(await store(env).googleToken('d2')).toBeNull();
  });

  test('a network failure of the code exchange → 502 "Google could not be reached"', async () => {
    const env = newEnv();
    const { get, url } = await started(env, (u) => {
      if (u === TOKEN_URL) throw new TypeError('network');
      return undefined;
    });
    const res = await get(`/oauth/callback?code=CODE&state=${stateOf(url)}`);
    expect(res.status).toBe(502);
    expect(res.headers.get('Content-Type')).toContain('text/html');
    expect(await res.text()).toContain('<h1>Google could not be reached</h1><p>Start again from Kompas Settings.</p>');
  });
});

describe('the Done page links back to where Connect was started', () => {
  const done = async (origin: string | undefined) => {
    const env = newEnv();
    const { get, url } = await startedFrom(origin, env, tokenReply(`${EVENTS} ${LIST}`));
    return (await get(`/oauth/callback?code=CODE&state=${url.searchParams.get('state')}`)).text();
  };

  test('started from the local dev server → back to localhost', async () => {
    expect(await done('http://localhost:8081')).toContain('<a href="http://localhost:8081/kompas/">Go back to Kompas</a>');
  });

  test('started from an origin not allowed → the production Kompas', async () => {
    expect(await done('https://evil.example')).toContain('<a href="https://samuell129.github.io/kompas/">Go back to Kompas</a>');
  });
});

test('a token answer with both scopes but no refresh token stores nothing and says Google refused the helper', async () => {
  const env = newEnv();
  const noRefresh: Route = (u) => (u === TOKEN_URL ? { body: { access_token: 'AT', scope: `${EVENTS} ${LIST}` } } : undefined);
  const { get, url } = await started(env, noRefresh);
  const res = await get(`/oauth/callback?code=CODE&state=${url.searchParams.get('state')}`);
  expect(res.status).toBe(502);
  expect(await res.text()).toContain('<h1>Google refused the helper</h1>');
  expect(await store(env).googleToken('d2')).toBeNull();
});

test('callback with an unknown state does not call Google', async () => {
  const env = newEnv();
  const { f, get } = setup(env, tokenReply(`${EVENTS} ${LIST}`));
  const res = await get('/oauth/callback?code=CODE&state=nope');
  expect(res.status).toBe(400);
  expect(await res.text()).toContain('<h1>This link has expired</h1>');
  expect(tokenCalls(f)).toHaveLength(0);
});

test('callback on a helper that is not set up answers 400 without calling Google', async () => {
  const env = { ...newEnv(), TOKEN_KEY: undefined };
  const { f, get } = setup(env, tokenReply(`${EVENTS} ${LIST}`));
  const res = await get('/oauth/callback?code=CODE&state=x');
  expect(res.status).toBe(400);
  expect(await res.text()).toContain('<h1>The helper is not set up</h1>');
  expect(f.calls).toHaveLength(0);
});

test('disconnect revokes the refresh token and deletes it', async () => {
  const env = newEnv();
  await store(env).addMember('d2', 'Friend', 1);
  await store(env).setGoogleToken('d2', 'R2');
  const { f, post } = setup(env, (url) => (url === REVOKE_URL ? { body: {} } : undefined));
  const res = await post('/google/disconnect');
  expect(res.status).toBe(204);
  const call = f.calls.find((c) => c.url === REVOKE_URL)!;
  expect(call.method).toBe('POST');
  expect(new URLSearchParams(call.body).get('token')).toBe('R2');
  expect(await store(env).googleToken('d2')).toBeNull();
});

test('disconnect deletes the token even when Google refuses the revoke', async () => {
  const env = newEnv();
  await store(env).addMember('d2', 'Friend', 1);
  await store(env).setGoogleToken('d2', 'R2');
  const { post } = setup(env, (url) => (url === REVOKE_URL ? { status: 400, body: {} } : undefined));
  expect((await post('/google/disconnect')).status).toBe(204);
  expect(await store(env).googleToken('d2')).toBeNull();
});

test('disconnect deletes the token even when the revoke call fails on the network', async () => {
  const env = newEnv();
  await store(env).addMember('d2', 'Friend', 1);
  await store(env).setGoogleToken('d2', 'R2');
  const { post } = setup(env, (url) => {
    if (url === REVOKE_URL) throw new TypeError('network');
    return undefined;
  });
  expect((await post('/google/disconnect')).status).toBe(204);
  expect(env.KOMPAS.data.has('google:d2')).toBe(false);
});

test('the old one-time owner pages are gone', async () => {
  const { get } = setup(newEnv());
  expect((await get('/oauth/start')).status).toBe(404);
  expect((await get('/oauth/other')).status).toBe(404);
});

describe('before anything is connected, a page says whose Kompas it is', () => {
  test('it names the member who started, asks Google nothing yet, and can not be framed', async () => {
    const env = newEnv();
    const { f, visit, confirm, url } = await started(env, tokenReply(`${EVENTS} ${LIST}`));
    await store(env).addMember('d2', 'Eva <b>', 1);
    const res = await visit(`/oauth/callback?code=${encodeURIComponent('4/a"b')}&state=${url.searchParams.get('state')}`);
    const html = await res.text();
    expect(html).toContain('Eva &lt;b&gt;');
    expect(html).toContain('close this page');
    expect(res.headers.get('X-Frame-Options')).toBe('DENY');
    expect(res.headers.get('Referrer-Policy')).toBe('no-referrer');
    expect(html).toContain('value="4/a&quot;b"');
    expect(tokenCalls(f)).toHaveLength(0);
    expect(await store(env).googleToken('d2')).toBeNull();
    expect((await confirm(html.replace('&quot;', ''))).status).toBe(200);
    expect(await store(env).googleToken('d2')).toBe('R2');
    expect((await confirm(html)).status).toBe(400); // once only
  });

  test('the owner is named as the owner', async () => {
    const env = newEnv();
    const { visit, post } = setup(env);
    const { url } = (await (await post('/google/connect', 'd1')).json()) as { url: string };
    const html = await (await visit(`/oauth/callback?code=C&state=${new URL(url).searchParams.get('state')}`)).text();
    expect(html).toContain('the owner of this helper');
  });

  test('a member removed before the page is told the link has expired', async () => {
    const env = newEnv();
    const { f, visit, url } = await started(env, tokenReply(`${EVENTS} ${LIST}`));
    await store(env).removeMember('d2');
    const res = await visit(`/oauth/callback?code=C&state=${url.searchParams.get('state')}`);
    expect(res.status).toBe(400);
    expect(tokenCalls(f)).toHaveLength(0);
  });

  test('confirming with a state that was never asked is refused', async () => {
    const env = newEnv();
    const { confirm, url, f } = await started(env, tokenReply(`${EVENTS} ${LIST}`));
    const res = await confirm(`name="state" value="${url.searchParams.get('state')}" name="code" value="C"`);
    expect(res.status).toBe(400); // the first state is not the page's own
    expect(tokenCalls(f)).toHaveLength(0);
  });
});
