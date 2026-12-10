/** @jest-environment node */
import { createHandler } from '../../helper/src/index';
import { createGoogleRoute } from '../../helper/src/google';
import { fakeFetch, graph, type Route } from './fakeFetch';
import { fakeKv, TEST_TOKEN_KEY } from './fakeKv';

const BASE = 'https://kompas-helper.example.workers.dev';
const ENV = {
  OWNER_DRIVE_ID: 'd1',
  KOMPAS: fakeKv(),
  TOKEN_KEY: TEST_TOKEN_KEY,
  GOOGLE_CLIENT_ID: 'cid',
  GOOGLE_CLIENT_SECRET: 'secret',
  GOOGLE_REFRESH_TOKEN: 'refresh',
};
const API = 'https://www.googleapis.com/calendar/v3';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';

const tokenOk: Route = (url) => (url === TOKEN_URL ? { body: { access_token: 'AT', expires_in: 3600 } } : undefined);

function setup(...routes: Route[]) {
  let now = 0;
  const f = fakeFetch(graph, tokenOk, ...routes);
  const handler = createHandler({ fetch: f, now: () => now, routes: [createGoogleRoute()] });
  const call = (path: string, method = 'GET', body?: unknown) =>
    handler(
      new Request(BASE + path, {
        method,
        headers: { Authorization: 'Bearer good-D1', Origin: 'https://samuell129.github.io', 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
      ENV,
    );
  return { f, call, advance: (ms: number) => (now += ms) };
}
const google = (f: ReturnType<typeof fakeFetch>) => f.calls.filter((c) => c.url.startsWith(API));
const enc = encodeURIComponent;

test('the access token comes from the refresh token and is reused until 60 s before it expires', async () => {
  const { f, call, advance } = setup((url) => (url.startsWith(`${API}/users/me/calendarList`) ? { body: { items: [] } } : undefined));
  await call('/calendars');
  await call('/calendars');
  const tokenCalls = () => f.calls.filter((c) => c.url === TOKEN_URL);
  expect(tokenCalls()).toHaveLength(1);
  expect(tokenCalls()[0].method).toBe('POST');
  const form = new URLSearchParams(tokenCalls()[0].body);
  expect(form.get('grant_type')).toBe('refresh_token');
  expect(form.get('refresh_token')).toBe('refresh');
  expect(google(f)[0].headers.authorization).toBe('Bearer AT');
  advance(3600_000 - 59_000);
  await call('/calendars');
  expect(tokenCalls()).toHaveLength(2);
});

test('Google refusing the refresh token → 502 google-auth', async () => {
  const f = fakeFetch(graph, (url) => (url === TOKEN_URL ? { status: 400, body: { error: 'invalid_grant' } } : undefined));
  const handler = createHandler({ fetch: f, now: () => 0, routes: [createGoogleRoute()] });
  const res = await handler(new Request(BASE + '/calendars', { headers: { Authorization: 'Bearer good-D1' } }), ENV);
  expect(res.status).toBe(502);
  expect(await res.json()).toEqual({ error: 'google-auth' });
});

test('GET /calendars maps backgroundColor and primary', async () => {
  const items = [
    { id: 'me@x.cz', summary: 'Samuel', backgroundColor: '#9fe1e7', primary: true },
    { id: 'w#cz', summary: 'Work', backgroundColor: '#ff0000' },
  ];
  const { call } = setup((url) => (url.startsWith(`${API}/users/me/calendarList`) ? { body: { items } } : undefined));
  const res = await call('/calendars');
  expect(await res.json()).toEqual({
    calendars: [
      { id: 'me@x.cz', name: 'Samuel', color: '#9fe1e7', primary: true },
      { id: 'w#cz', name: 'Work', color: '#ff0000', primary: false },
    ],
  });
});

test('GET /events lists both calendars, follows nextPageToken, adds calendarId', async () => {
  const { f, call } = setup((url) => {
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
  const { f, call } = setup((url) => (url.includes('/events?') ? { body: { items: [] } } : undefined));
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
  const { f, call } = setup((url, init) =>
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
  const { f, call } = setup(series);
  await call('/events/c/abc_20261213', 'PATCH', { scope: 'this', event: { summary: 'Moved' } });
  await call('/events/c/abc_20261213', 'PATCH', { scope: 'all', event: { summary: 'Renamed' } });
  const patches = google(f).filter((c) => c.method === 'PATCH');
  expect(patches.map((c) => c.url)).toEqual([`${API}/calendars/c/events/abc_20261213`, `${API}/calendars/c/events/abc`]);
  expect(JSON.parse(patches[1].body!)).toEqual({ summary: 'Renamed' });
});

test("PATCH scope all with new times keeps the series' first day and applies the new times", async () => {
  const { f, call } = setup(series);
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
    start: { dateTime: '2026-01-04T11:30:00', timeZone: 'Europe/Prague' },
    end: { dateTime: '2026-01-04T12:30:00', timeZone: 'Europe/Prague' },
  });
});

test('DELETE scope all deletes the series; scope this the instance', async () => {
  const { f, call } = setup(series);
  expect((await call('/events/c/abc_20261213?scope=all', 'DELETE')).status).toBe(204);
  expect((await call('/events/c/abc_20261213?scope=this', 'DELETE')).status).toBe(204);
  expect(
    google(f)
      .filter((c) => c.method === 'DELETE')
      .map((c) => c.url),
  ).toEqual([`${API}/calendars/c/events/abc`, `${API}/calendars/c/events/abc_20261213`]);
});

test('an event gone in Google → 404 gone (404 and 410)', async () => {
  const { call } = setup((url) =>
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
  const { call } = setup(series, (url) =>
    url.startsWith(`${API}/calendars/c/events/abc/instances`)
      ? { body: { items: Array.from({ length: 52 }, (_, i) => ({ id: `i${i}` })), ...(more ? { nextPageToken: 'n' } : {}) } }
      : undefined,
  );
  expect(await (await call('/events/c/abc_20261213/series')).json()).toEqual({ title: 'Sunday service', count: 52 });
  more = true;
  expect(await (await call('/events/c/abc_20261213/series')).json()).toEqual({ title: 'Sunday service', count: null });
});

test('another Google error → 502 google with its status', async () => {
  const { call } = setup((url) => (url.includes('/calendarList') ? { status: 500 } : undefined));
  const res = await call('/calendars');
  expect(res.status).toBe(502);
  expect(await res.json()).toEqual({ error: 'google', status: 500 });
});
