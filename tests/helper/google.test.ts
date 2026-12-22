/** @jest-environment node */
import { createHandler } from '../../helper/src/index';
import { createGoogleRoute } from '../../helper/src/google';
import { createMembersRoute } from '../../helper/src/membersRoute';
import { createConnectRoute } from '../../helper/src/oauth';
import { fakeFetch, graph, type Route } from './fakeFetch';
import { createStore } from '../../helper/src/store';
import { fakeKv, TEST_TOKEN_KEY } from './fakeKv';

const BASE = 'https://kompas-helper.example.workers.dev';
function newEnv() {
  return { OWNER_DRIVE_ID: 'd1', KOMPAS: fakeKv(), TOKEN_KEY: TEST_TOKEN_KEY, GOOGLE_CLIENT_ID: 'cid', GOOGLE_CLIENT_SECRET: 'secret' };
}
type TestEnv = ReturnType<typeof newEnv>;
/** An env whose KV holds the owner (d1) with a stored Google approval, and a member d2 with one too. */
async function seededEnv(): Promise<TestEnv> {
  const env = newEnv();
  const store = createStore(env.KOMPAS, TEST_TOKEN_KEY);
  await store.addMember('d2', 'Friend', 1);
  await store.setGoogleToken('d1', 'refresh-d1');
  await store.setGoogleToken('d2', 'refresh-d2');
  return env;
}
async function ownerEnv(): Promise<TestEnv> {
  const env = newEnv();
  await createStore(env.KOMPAS, TEST_TOKEN_KEY).setGoogleToken('d1', 'refresh');
  return env;
}
const API = 'https://www.googleapis.com/calendar/v3';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';

/** The token endpoint answers `AT-<refresh token>` so a test can tell whose token was used. */
const tokenOk: Route = (url, init) =>
  url === TOKEN_URL ? { body: { access_token: `AT-${new URLSearchParams(init.body).get('refresh_token')}`, expires_in: 3600 } } : undefined;

function setup(env: TestEnv, ...routes: Route[]) {
  let now = 0;
  const f = fakeFetch(graph, tokenOk, ...routes);
  const handler = createHandler({ fetch: f, now: () => now, routes: [createGoogleRoute()] });
  const callAs = (drive: string, path: string, method = 'GET', body?: unknown) =>
    handler(
      new Request(BASE + path, {
        method,
        headers: { Authorization: `Bearer good-${drive}`, Origin: 'https://samuell129.github.io', 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
      env,
    );
  const call = (path: string, method = 'GET', body?: unknown) => callAs('d1', path, method, body);
  return { f, call, callAs, advance: (ms: number) => (now += ms) };
}
const google = (f: ReturnType<typeof fakeFetch>) => f.calls.filter((c) => c.url.startsWith(API));
const enc = encodeURIComponent;

const calList = (url: string) => (url.startsWith(`${API}/users/me/calendarList`) ? { body: { items: [] } } : undefined);

test('each member gets an access token from their own refresh token', async () => {
  const { f, callAs } = setup(await seededEnv(), calList);
  await callAs('d1', '/calendars');
  await callAs('d2', '/calendars');
  const forms = f.calls.filter((c) => c.url === TOKEN_URL).map((c) => new URLSearchParams(c.body).get('refresh_token'));
  expect(forms).toEqual(['refresh-d1', 'refresh-d2']);
  expect(google(f).map((c) => c.headers.authorization)).toEqual(['Bearer AT-refresh-d1', 'Bearer AT-refresh-d2']);
});

test('no stored approval → 409 google-not-connected and Google is never called', async () => {
  const { f, call } = setup(newEnv(), calList);
  const res = await call('/calendars');
  expect(res.status).toBe(409);
  expect(await res.json()).toEqual({ error: 'google-not-connected' });
  expect(f.calls.filter((c) => c.url === TOKEN_URL || c.url.startsWith(API))).toHaveLength(0);
});

test('an undecryptable stored approval → 409 google-not-connected', async () => {
  const env = newEnv();
  env.KOMPAS.data.set('google:d1', 'garbage');
  const res = await setup(env, calList).call('/calendars');
  expect(res.status).toBe(409);
  expect(await res.json()).toEqual({ error: 'google-not-connected' });
  expect(env.KOMPAS.data.has('google:d1')).toBe(false); // People then says "Google not connected" too
});

test('a missing approval → 409 and nothing is deleted (a stale KV read must not destroy a fresh approval)', async () => {
  const env = newEnv();
  const del = jest.spyOn(env.KOMPAS, 'delete');
  const res = await setup(env, calList).call('/calendars');
  expect(res.status).toBe(409);
  expect(del).not.toHaveBeenCalledWith('google:d1');
});

test('a 401 with the approval missing → 409 and nothing is deleted', async () => {
  const env = await ownerEnv();
  let revoked = false;
  const { call } = setup(env, (url) => (revoked && url.includes('/calendarList') ? { status: 401 } : undefined), calList);
  expect((await call('/calendars')).status).toBe(200);
  env.KOMPAS.data.delete('google:d1');
  revoked = true;
  const del = jest.spyOn(env.KOMPAS, 'delete');
  expect((await call('/calendars')).status).toBe(409);
  expect(del).not.toHaveBeenCalledWith('google:d1');
});

test('a 401 with an unreadable approval → 409 and it is deleted', async () => {
  const env = await ownerEnv();
  let revoked = false;
  const { call } = setup(env, (url) => (revoked && url.includes('/calendarList') ? { status: 401 } : undefined), calList);
  expect((await call('/calendars')).status).toBe(200);
  env.KOMPAS.data.set('google:d1', 'garbage');
  revoked = true;
  expect((await call('/calendars')).status).toBe(409);
  expect(env.KOMPAS.data.has('google:d1')).toBe(false);
});

test('a 401 after Disconnect in another isolate (cached access token, approval gone) → 409 google-not-connected', async () => {
  const env = await ownerEnv();
  let revoked = false;
  const { call } = setup(env, (url) => (revoked && url.includes('/calendarList') ? { status: 401 } : undefined), calList);
  expect((await call('/calendars')).status).toBe(200);
  env.KOMPAS.data.delete('google:d1'); // another isolate disconnected; this one still holds the access token
  revoked = true;
  const res = await call('/calendars');
  expect(res.status).toBe(409);
  expect(await res.json()).toEqual({ error: 'google-not-connected' });
});

test('a network failure calling the Calendar API → 502 google', async () => {
  const env = await ownerEnv();
  const ok = fakeFetch(graph, tokenOk);
  const boom = ((url: string, init: RequestInit) => {
    if (url.startsWith(API)) throw new TypeError('network');
    return ok(url, init);
  }) as unknown as typeof fetch;
  const handler = createHandler({ fetch: boom, now: () => 0, routes: [createGoogleRoute()] });
  const res = await handler(new Request(BASE + '/calendars', { headers: { Authorization: 'Bearer good-d1' } }), env);
  expect(res.status).toBe(502);
  expect(await res.json()).toEqual({ error: 'google', status: 0 });
});

test("Google answering 401 clears only that member's cached access token", async () => {
  let bad = true;
  const { f, callAs } = setup(
    await seededEnv(),
    (url, init) =>
      bad && url.includes('/calendarList') && new Headers(init.headers).get('Authorization') === 'Bearer AT-refresh-d1'
        ? { status: 401 }
        : undefined,
    calList,
  );
  await callAs('d2', '/calendars');
  expect((await callAs('d1', '/calendars')).status).toBe(502);
  bad = false;
  await callAs('d2', '/calendars');
  await callAs('d1', '/calendars');
  const tokens = f.calls.filter((c) => c.url === TOKEN_URL).map((c) => new URLSearchParams(c.body).get('refresh_token'));
  expect(tokens).toEqual(['refresh-d2', 'refresh-d1', 'refresh-d1']);
});

test('the access token comes from the refresh token and is reused until 60 s before it expires', async () => {
  const { f, call, advance } = setup(await ownerEnv(), calList);
  await call('/calendars');
  await call('/calendars');
  const tokenCalls = () => f.calls.filter((c) => c.url === TOKEN_URL);
  expect(tokenCalls()).toHaveLength(1);
  expect(tokenCalls()[0].method).toBe('POST');
  const form = new URLSearchParams(tokenCalls()[0].body);
  expect(form.get('grant_type')).toBe('refresh_token');
  expect(form.get('refresh_token')).toBe('refresh');
  expect(google(f)[0].headers.authorization).toBe('Bearer AT-refresh');
  advance(3600_000 - 59_000);
  await call('/calendars');
  expect(tokenCalls()).toHaveLength(2);
});

const refuse =
  (status: number, error = 'invalid_grant'): Route =>
  (url) =>
    url === TOKEN_URL ? { status, body: { error } } : undefined;

async function refreshWith(route: Route) {
  const env = await ownerEnv();
  const handler = createHandler({ fetch: fakeFetch(graph, route), now: () => 0, routes: [createGoogleRoute()] });
  const res = await handler(new Request(BASE + '/calendars', { headers: { Authorization: 'Bearer good-D1' } }), env);
  return { res, env };
}

test('Google answering invalid_grant (400) → 502 google-auth and the approval is deleted', async () => {
  const { res, env } = await refreshWith(refuse(400, 'invalid_grant'));
  expect(res.status).toBe(502);
  expect(await res.json()).toEqual({ error: 'google-auth' });
  expect(env.KOMPAS.data.has('google:d1')).toBe(false);
});

test('Google answering invalid_client (401, a wrong client secret) → 502 google-auth but the approval stays', async () => {
  const { res, env } = await refreshWith(refuse(401, 'invalid_client'));
  expect(res.status).toBe(502);
  expect(await res.json()).toEqual({ error: 'google-auth' });
  expect(env.KOMPAS.data.has('google:d1')).toBe(true);
});

test('a token refusal without a JSON body keeps the approval', async () => {
  const { res, env } = await refreshWith((url) => (url === TOKEN_URL ? { status: 400, body: 'nope' } : undefined));
  expect(res.status).toBe(502);
  expect(env.KOMPAS.data.has('google:d1')).toBe(true);
});

test.each([
  ['not JSON', 'nope'],
  ['without access_token', { expires_in: 3600 }],
])('a token answer (200) %s → 502 google-auth and the approval stays', async (_label, body) => {
  const { res, env } = await refreshWith((url) => (url === TOKEN_URL ? { body } : undefined));
  expect(res.status).toBe(502);
  expect(await res.json()).toEqual({ error: 'google-auth' });
  expect(env.KOMPAS.data.has('google:d1')).toBe(true);
});

test('a Google outage (5xx or network failure) → 502 google-auth but the approval stays', async () => {
  const env = await ownerEnv();
  const down = fakeFetch(graph, refuse(503));
  const boom = ((url: string, init: RequestInit) => {
    if (url === TOKEN_URL) throw new Error('network');
    return down(url, init);
  }) as unknown as typeof fetch;
  for (const fetchFn of [down as typeof fetch, boom]) {
    const handler = createHandler({ fetch: fetchFn, now: () => 0, routes: [createGoogleRoute()] });
    const res = await handler(new Request(BASE + '/calendars', { headers: { Authorization: 'Bearer good-D1' } }), env);
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: 'google-auth' });
    expect(env.KOMPAS.data.has('google:d1')).toBe(true);
  }
});

test("a refused refresh deletes only that member's approval", async () => {
  const env = await seededEnv();
  let refused = false;
  const f = fakeFetch(
    graph,
    (url) => (refused && url === TOKEN_URL ? { status: 400, body: { error: 'invalid_grant' } } : undefined),
    tokenOk,
    calList,
  );
  let now = 0;
  const handler = createHandler({ fetch: f, now: () => now, routes: [createGoogleRoute()] });
  const as = (drive: string) => handler(new Request(BASE + '/calendars', { headers: { Authorization: `Bearer good-${drive}` } }), env);
  expect((await as('d1')).status).toBe(200);
  expect((await as('d2')).status).toBe(200);
  refused = true;
  now += 3600_000;
  expect((await as('d1')).status).toBe(502);
  expect(env.KOMPAS.data.has('google:d1')).toBe(false);
  expect(env.KOMPAS.data.has('google:d2')).toBe(true);
});

describe('a forgotten approval also forgets its cached access token', () => {
  const revoke: Route = (url) => (url === 'https://oauth2.googleapis.com/revoke' ? { body: {} } : undefined);
  function full(env: TestEnv) {
    const f = fakeFetch(graph, tokenOk, revoke, calList);
    const handler = createHandler({ fetch: f, now: () => 0, routes: [createConnectRoute(), createMembersRoute(), createGoogleRoute()] });
    const as = (drive: string, path: string, method = 'GET', body?: unknown) =>
      handler(
        new Request(BASE + path, {
          method,
          headers: { Authorization: `Bearer good-${drive}` },
          body: body === undefined ? undefined : JSON.stringify(body),
        }),
        env,
      );
    return { f, as };
  }

  test('after Disconnect, /calendars → 409 google-not-connected without calling Google', async () => {
    const { f, as } = full(await seededEnv());
    expect((await as('d2', '/calendars')).status).toBe(200);
    expect((await as('d2', '/google/disconnect', 'POST')).status).toBe(204);
    const before = google(f).length;
    const res = await as('d2', '/calendars');
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'google-not-connected' });
    expect(google(f)).toHaveLength(before);
  });

  test('after the owner removes a member (and invites them again), /calendars → 409 google-not-connected', async () => {
    const { f, as } = full(await seededEnv());
    expect((await as('d2', '/calendars')).status).toBe(200);
    expect((await as('d1', '/members/d2', 'DELETE')).status).toBe(204);
    expect((await as('d1', '/members/d2', 'PUT', { name: 'Friend' })).status).toBe(204);
    const before = google(f).length;
    const res = await as('d2', '/calendars');
    expect(res.status).toBe(409);
    expect(google(f)).toHaveLength(before);
  });
});

test('GET /calendars maps backgroundColor and primary', async () => {
  const items = [
    { id: 'me@x.cz', summary: 'Samuel', backgroundColor: '#9fe1e7', primary: true },
    { id: 'w#cz', summary: 'Work', backgroundColor: '#ff0000' },
  ];
  const { call } = setup(await ownerEnv(), (url) => (url.startsWith(`${API}/users/me/calendarList`) ? { body: { items } } : undefined));
  const res = await call('/calendars');
  expect(await res.json()).toEqual({
    calendars: [
      { id: 'me@x.cz', name: 'Samuel', color: '#9fe1e7', primary: true },
      { id: 'w#cz', name: 'Work', color: '#ff0000', primary: false },
    ],
  });
});

test('GET /events lists both calendars, follows nextPageToken, adds calendarId', async () => {
  const { f, call } = setup(await ownerEnv(), (url) => {
    if (url.startsWith(`${API}/calendars/${enc('a@x')}/events`)) {
      return new URL(url).searchParams.get('pageToken') === 'p2'
        ? { body: { items: [{ id: 'e2', start: { date: '2026-12-02' }, end: { date: '2026-12-03' } }] } }
        : { body: { items: [{ id: 'e1', start: { date: '2026-12-01' }, end: { date: '2026-12-02' } }], nextPageToken: 'p2' } };
    }
    if (url.startsWith(`${API}/calendars/${enc('b#y')}/events`)) {
      return { body: { items: [{ id: 'e3', start: { date: '2026-12-05' }, end: { date: '2026-12-06' } }] } };
    }
    return undefined;
  });
  const res = await call(`/events?from=2026-12-01&to=2027-01-01&calendars=${enc('a@x')},${enc('b#y')}`);
  const body = (await res.json()) as { events: { id: string; calendarId: string }[] };
  expect(body.events.map((e) => [e.id, e.calendarId])).toEqual([
    ['e1', 'a@x'],
    ['e2', 'a@x'],
    ['e3', 'b#y'],
  ]);
  const q = new URL(google(f)[0].url).searchParams;
  expect(q.get('singleEvents')).toBe('true');
  expect(q.get('orderBy')).toBe('startTime');
});

test('GET /events asks for Prague midnights, winter and summer', async () => {
  const { f, call } = setup(await ownerEnv(), (url) => (url.includes('/events?') ? { body: { items: [] } } : undefined));
  const asked = (i: number) => new URL(google(f)[i].url).searchParams;
  await call('/events?from=2026-12-01&to=2027-01-01&calendars=a');
  expect(asked(0).get('timeMin')).toBe('2026-12-01T00:00:00+01:00');
  expect(asked(0).get('timeMax')).toBe('2027-01-01T00:00:00+01:00');
  await call('/events?from=2026-07-01&to=2026-08-01&calendars=a');
  expect(asked(1).get('timeMin')).toBe('2026-07-01T00:00:00+02:00');
  await call('/events?from=2026-03-29&to=2026-03-30&calendars=a');
  expect(asked(2).get('timeMin')).toBe('2026-03-29T00:00:00+01:00');
  expect(asked(2).get('timeMax')).toBe('2026-03-30T00:00:00+02:00');
});

test('POST /events creates in the given calendar', async () => {
  const { f, call } = setup(await ownerEnv(), (url, init) =>
    url === `${API}/calendars/${enc('a@x')}/events` && init.method === 'POST'
      ? { body: { id: 'new1', summary: 'Dentist', start: {}, end: {} } }
      : undefined,
  );
  const res = await call('/events', 'POST', { calendarId: 'a@x', event: { summary: 'Dentist' } });
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ event: { id: 'new1', summary: 'Dentist', start: {}, end: {}, calendarId: 'a@x' } });
  expect(JSON.parse(google(f)[0].body!)).toEqual({ summary: 'Dentist' });
});

const instance = {
  id: 'abc_20261213',
  recurringEventId: 'abc',
  summary: 'Sunday service',
  start: { dateTime: '2026-12-13T10:00:00+01:00' },
  end: { dateTime: '2026-12-13T11:00:00+01:00' },
};
const master = {
  id: 'abc',
  summary: 'Sunday service',
  start: { dateTime: '2026-01-04T10:00:00+01:00', timeZone: 'Europe/Prague' },
  end: { dateTime: '2026-01-04T11:00:00+01:00', timeZone: 'Europe/Prague' },
};
const series: Route = (url, init) => {
  if (url === `${API}/calendars/c/events/abc_20261213` && init.method === 'GET') return { body: instance };
  if (url === `${API}/calendars/c/events/abc` && init.method === 'GET') return { body: master };
  if (url.startsWith(`${API}/calendars/c/events/`) && init.method === 'PATCH') return { body: {} };
  if (url.startsWith(`${API}/calendars/c/events/`) && init.method === 'DELETE') return { status: 204 };
  return undefined;
};

test('PATCH scope this patches the instance; scope all patches recurringEventId', async () => {
  const { f, call } = setup(await ownerEnv(), series);
  await call('/events/c/abc_20261213', 'PATCH', { scope: 'this', event: { summary: 'Moved' } });
  await call('/events/c/abc_20261213', 'PATCH', { scope: 'all', event: { summary: 'Renamed' } });
  const patches = google(f).filter((c) => c.method === 'PATCH');
  expect(patches.map((c) => c.url)).toEqual([`${API}/calendars/c/events/abc_20261213`, `${API}/calendars/c/events/abc`]);
  expect(JSON.parse(patches[1].body!)).toEqual({ summary: 'Renamed' });
});

test("PATCH scope all with new times keeps the series' first day and applies the new times", async () => {
  const { f, call } = setup(await ownerEnv(), series);
  const res = await call('/events/c/abc_20261213', 'PATCH', {
    scope: 'all',
    event: {
      start: { dateTime: '2026-12-13T11:30:00', timeZone: 'Europe/Prague' },
      end: { dateTime: '2026-12-13T12:30:00', timeZone: 'Europe/Prague' },
    },
  });
  expect(res.status).toBe(200);
  const patch = google(f).find((c) => c.method === 'PATCH')!;
  expect(JSON.parse(patch.body!)).toEqual({
    start: { dateTime: '2026-01-04T11:30:00', timeZone: 'Europe/Prague', date: null },
    end: { dateTime: '2026-01-04T12:30:00', timeZone: 'Europe/Prague', date: null },
  });
});

test('DELETE scope all deletes the series; scope this the instance', async () => {
  const { f, call } = setup(await ownerEnv(), series);
  expect((await call('/events/c/abc_20261213?scope=all', 'DELETE')).status).toBe(204);
  expect((await call('/events/c/abc_20261213?scope=this', 'DELETE')).status).toBe(204);
  expect(
    google(f)
      .filter((c) => c.method === 'DELETE')
      .map((c) => c.url),
  ).toEqual([`${API}/calendars/c/events/abc`, `${API}/calendars/c/events/abc_20261213`]);
});

test('an event gone in Google → 404 gone (404 and 410)', async () => {
  const { call } = setup(await ownerEnv(), (url) =>
    url.endsWith('/events/x404') ? { status: 404 } : url.endsWith('/events/x410') ? { status: 410 } : undefined,
  );
  for (const id of ['x404', 'x410']) {
    const res = await call(`/events/c/${id}?scope=this`, 'DELETE');
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'gone' });
  }
});

test('series of 52 → { title, count: 52 }; a nextPageToken → count null', async () => {
  let more = false;
  const { call } = setup(await ownerEnv(), series, (url) =>
    url.startsWith(`${API}/calendars/c/events/abc/instances`)
      ? { body: { items: Array.from({ length: 52 }, (_, i) => ({ id: `i${i}` })), ...(more ? { nextPageToken: 'n' } : {}) } }
      : undefined,
  );
  expect(await (await call('/events/c/abc_20261213/series')).json()).toEqual({ title: 'Sunday service', count: 52 });
  more = true;
  expect(await (await call('/events/c/abc_20261213/series')).json()).toEqual({ title: 'Sunday service', count: null });
});

test('another Google error → 502 google with its status', async () => {
  const { call } = setup(await ownerEnv(), (url) => (url.includes('/calendarList') ? { status: 500 } : undefined));
  const res = await call('/calendars');
  expect(res.status).toBe(502);
  expect(await res.json()).toEqual({ error: 'google', status: 500 });
});

test('PATCH: a timed event made all-day (and back) clears the other kind of time, which Google would refuse', async () => {
  const { f, call } = setup(await ownerEnv(), series);
  await call('/events/c/abc_20261213', 'PATCH', { scope: 'this', event: { start: { date: '2026-12-13' }, end: { date: '2026-12-14' } } });
  await call('/events/c/abc_20261213', 'PATCH', { scope: 'all', event: { start: { date: '2026-12-13' }, end: { date: '2026-12-14' } } });
  const [one, all] = google(f)
    .filter((c) => c.method === 'PATCH')
    .map((c) => JSON.parse(c.body!));
  expect(one.start).toEqual({ date: '2026-12-13', dateTime: null, timeZone: null });
  expect(one.end).toEqual({ date: '2026-12-14', dateTime: null, timeZone: null });
  expect(all.start).toEqual({ date: '2026-01-04', dateTime: null, timeZone: null });
});
