/** @jest-environment node */
import { createHandler } from '../../helper/src/index';
import { fakeFetch, graph } from './fakeFetch';
import { fakeKv, TEST_TOKEN_KEY } from './fakeKv';

const APP = 'https://samuell129.github.io';
const BASE = 'https://kompas-helper.example.workers.dev';

function call(
  path: string,
  init: { method?: string; token?: string; origin?: string } = {},
  env: Record<string, unknown> = { OWNER_DRIVE_ID: 'd1', KOMPAS: fakeKv(), TOKEN_KEY: TEST_TOKEN_KEY },
) {
  const handler = createHandler({ fetch: fakeFetch(graph), now: () => 0 });
  const headers: Record<string, string> = { Origin: init.origin ?? APP };
  if (init.token) headers.Authorization = `Bearer ${init.token}`;
  return handler(new Request(BASE + path, { method: init.method ?? 'GET', headers }), env as never);
}

test("OPTIONS from the app's origin gets CORS headers", async () => {
  const res = await call('/events', { method: 'OPTIONS' });
  expect(res.status).toBe(204);
  expect(res.headers.get('Access-Control-Allow-Origin')).toBe(APP);
  expect(res.headers.get('Access-Control-Allow-Methods')).toBe('GET, POST, PUT, PATCH, DELETE, OPTIONS');
  expect(res.headers.get('Access-Control-Allow-Headers')).toBe('Authorization, Content-Type');
});

test('the local dev origin is allowed too', async () => {
  const res = await call('/events', { method: 'OPTIONS', origin: 'http://localhost:8081' });
  expect(res.headers.get('Access-Control-Allow-Origin')).toBe('http://localhost:8081');
});

test('another origin gets no CORS header', async () => {
  const res = await call('/events', { method: 'OPTIONS', origin: 'https://evil.example' });
  expect(res.headers.get('Access-Control-Allow-Origin')).toBeNull();
});

test('no token → 401 no-token', async () => {
  const res = await call('/calendars');
  expect(res.status).toBe(401);
  expect(await res.json()).toEqual({ error: 'no-token' });
});

test('another account → 403 not-member', async () => {
  const res = await call('/calendars', { token: 'good-D2' });
  expect(res.status).toBe(403);
  expect(await res.json()).toEqual({ error: 'not-member' });
});

test('bad token → 401 bad-token', async () => {
  const res = await call('/calendars', { token: 'expired' });
  expect(res.status).toBe(401);
  expect(await res.json()).toEqual({ error: 'bad-token' });
});

test("GET /whoami before setup still returns that token's drive id, not-member and setUp false", async () => {
  const res = await call('/whoami', { token: 'good-D1' }, {});
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ driveId: 'd1', role: 'not-member', setUp: false });
  expect(res.headers.get('Access-Control-Allow-Origin')).toBe(APP);
});

test('GET /whoami with OWNER_DRIVE_ID set but a malformed TOKEN_KEY says setUp false', async () => {
  const res = await call('/whoami', { token: 'good-D1' }, { OWNER_DRIVE_ID: 'd1', KOMPAS: fakeKv(), TOKEN_KEY: 'not base64!' });
  expect(await res.json()).toEqual({ driveId: 'd1', role: 'not-member', setUp: false });
});

test('GET /whoami before setup asks Graph once for two calls (the token is remembered)', async () => {
  const f = fakeFetch(graph);
  const handler = createHandler({ fetch: f, now: () => 0 });
  const who = () => handler(new Request(BASE + '/whoami', { headers: { Authorization: 'Bearer good-D1' } }), {} as never);
  expect((await who()).status).toBe(200);
  expect((await who()).status).toBe(200);
  expect(f.calls).toHaveLength(1);
});

test('before OWNER_DRIVE_ID is set every other route is refused', async () => {
  const res = await call('/calendars', { token: 'good-D1' }, {});
  expect(res.status).toBe(403);
  expect(await res.json()).toEqual({ error: 'not-set-up' });
});

test('GET /whoami once set up tells the owner their role', async () => {
  const res = await call('/whoami', { token: 'good-D1' });
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ driveId: 'd1', role: 'owner', setUp: true });
});

test('GET /whoami with a bad token → 401, with Graph down → 502', async () => {
  expect((await call('/whoami', { token: 'expired' })).status).toBe(401);
  expect((await call('/whoami', { token: 'graph-down' })).status).toBe(502);
});

test('an unknown path → 404 not-found', async () => {
  const res = await call('/nope', { token: 'good-D1' });
  expect(res.status).toBe(404);
  expect(await res.json()).toEqual({ error: 'not-found' });
});

test('Microsoft Graph failing → 502 graph (not a bad token)', async () => {
  const res = await call('/calendars', { token: 'graph-down' });
  expect(res.status).toBe(502);
  expect(await res.json()).toEqual({ error: 'graph' });
});
