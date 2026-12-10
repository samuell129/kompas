/** @jest-environment node */
import { createHandler } from '../../helper/src/index';
import { icalRoute } from '../../helper/src/ical';
import { fakeFetch, graph, type Reply, type Route } from './fakeFetch';
import { fakeKv, TEST_TOKEN_KEY } from './fakeKv';

const APP = 'https://samuell129.github.io';
const BASE = 'https://kompas-helper.example.workers.dev';
const FEED = 'https://calendar.example/secret-abc/basic.ics';
const ICS = 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nEND:VCALENDAR\r\n';

/** Answers each listed address; a function reply may throw (the address unreachable). */
const feeds =
  (map: Record<string, Reply | (() => Reply)>): Route =>
  (url) => {
    const r = map[url];
    return typeof r === 'function' ? r() : r;
  };

function setup(map: Record<string, Reply | (() => Reply)>) {
  const f = fakeFetch(graph, feeds(map));
  const handler = createHandler({ fetch: f, now: () => 0, routes: [icalRoute] });
  const call = (body: unknown, init: { method?: string; token?: string } = {}) =>
    handler(
      new Request(BASE + '/ical', {
        method: init.method ?? 'POST',
        headers: { Origin: APP, Authorization: `Bearer ${init.token ?? 'good-D1'}`, 'Content-Type': 'application/json' },
        body: (init.method ?? 'POST') === 'POST' ? JSON.stringify(body) : undefined,
      }),
      { OWNER_DRIVE_ID: 'd1', KOMPAS: fakeKv(), TOKEN_KEY: TEST_TOKEN_KEY } as never,
    );
  const feedCalls = () => f.calls.filter((c) => c.url.startsWith('https://calendar.example') || c.url.startsWith('http://'));
  return { call, feedCalls };
}

const logs = () => ['log', 'error', 'warn', 'info'].map((m) => jest.spyOn(console, m as 'log').mockImplementation(() => undefined));
afterEach(() => jest.restoreAllMocks());

test('streams the calendar through as text/calendar', async () => {
  const { call, feedCalls } = setup({ [FEED]: { body: ICS } });
  const res = await call({ url: FEED });
  expect(res.status).toBe(200);
  expect(res.headers.get('Content-Type')).toBe('text/calendar; charset=utf-8');
  expect(res.headers.get('Access-Control-Allow-Origin')).toBe(APP);
  expect(await res.text()).toBe(ICS);
  expect(feedCalls()).toHaveLength(1);
  expect(feedCalls()[0].method).toBe('GET');
});

test('refuses a non-https address', async () => {
  const { call, feedCalls } = setup({});
  for (const url of ['http://calendar.example/a.ics', 'ftp://calendar.example/a.ics', 'not a url', 42]) {
    const res = await call({ url });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'bad-url' });
  }
  expect(feedCalls()).toHaveLength(0);
});

test('not a calendar', async () => {
  const { call } = setup({ [FEED]: { body: '<html>Sign in</html>' } });
  const res = await call({ url: FEED });
  expect(res.status).toBe(502);
  expect(await res.json()).toEqual({ error: 'ical', reason: 'not-calendar' });
});

test('a calendar with leading whitespace is still a calendar', async () => {
  const { call } = setup({ [FEED]: { body: '\r\n  ' + ICS } });
  expect((await call({ url: FEED })).status).toBe(200);
});

test('unreachable: an error status or a fetch that throws', async () => {
  for (const reply of [
    { status: 404, body: 'nope' },
    () => {
      throw new TypeError('network');
    },
  ]) {
    const { call } = setup({ [FEED]: reply as Reply });
    const res = await call({ url: FEED });
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: 'ical', reason: 'unreachable' });
  }
});

test('too large by Content-Length: its own reason', async () => {
  const { call } = setup({ [FEED]: { body: ICS, headers: { 'Content-Length': '6000000' } } });
  const res = await call({ url: FEED });
  expect(res.status).toBe(502);
  expect(await res.json()).toEqual({ error: 'ical', reason: 'too-large' });
});

test('too large without Content-Length: the stream stops past 5 MB', async () => {
  const { call } = setup({ [FEED]: { body: ICS + 'X'.repeat(5_000_001) } });
  const res = await call({ url: FEED });
  await expect(res.text()).rejects.toThrow();
});

test('follows https redirects only, at most 5 hops', async () => {
  const REAL = 'https://calendar.example/real.ics';
  const ok = setup({ [FEED]: { status: 302, headers: { Location: REAL } }, [REAL]: { body: ICS } });
  expect(await (await ok.call({ url: FEED })).text()).toBe(ICS);

  const plain = setup({ [FEED]: { status: 302, headers: { Location: 'http://calendar.example/real.ics' } } });
  expect(await (await plain.call({ url: FEED })).json()).toEqual({ error: 'ical', reason: 'unreachable' });
  expect(plain.feedCalls().some((c) => c.url.startsWith('http://'))).toBe(false);

  const hops: Record<string, Reply> = {};
  for (let i = 0; i < 7; i++)
    hops[i ? `https://calendar.example/${i}` : FEED] = { status: 302, headers: { Location: `https://calendar.example/${i + 1}` } };
  const loop = setup(hops);
  expect(await (await loop.call({ url: FEED })).json()).toEqual({ error: 'ical', reason: 'unreachable' });
  expect(loop.feedCalls().length).toBeLessThanOrEqual(6);
});

test('never echoes or logs the address', async () => {
  const spies = logs();
  const cases: Record<string, Reply | (() => Reply)>[] = [
    { [FEED]: { body: '<html/>' } },
    { [FEED]: { status: 500, body: FEED } },
    {
      [FEED]: () => {
        throw new Error('failed to fetch ' + FEED);
      },
    },
  ];
  for (const map of cases) {
    const { call } = setup(map);
    const text = await (await call({ url: FEED })).text();
    expect(text).not.toContain('secret-abc');
  }
  for (const s of spies) expect(s).not.toHaveBeenCalled();
});

test('owner only', async () => {
  const { call, feedCalls } = setup({ [FEED]: { body: ICS } });
  const res = await call({ url: FEED }, { token: 'good-OTHER' });
  expect(res.status).toBe(403);
  expect(feedCalls()).toHaveLength(0);
});

test('GET /ical is not the route', async () => {
  const { call } = setup({});
  const res = await call(undefined, { method: 'GET' });
  expect(res.status).toBe(404);
  expect(await res.json()).toEqual({ error: 'not-found' });
});
