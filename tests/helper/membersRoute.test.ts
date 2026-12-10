/** @jest-environment node */
import type { Env } from '../../helper/src/env';
import { createHandler } from '../../helper/src/index';
import { createMembersRoute } from '../../helper/src/membersRoute';
import { createStore } from '../../helper/src/store';
import { fakeFetch, graph, type Route } from './fakeFetch';
import { fakeKv, TEST_TOKEN_KEY } from './fakeKv';

const BASE = 'https://kompas-helper.example.workers.dev';
const REVOKE_URL = 'https://oauth2.googleapis.com/revoke';

function newEnv(): Env & { KOMPAS: ReturnType<typeof fakeKv> } {
  return { OWNER_DRIVE_ID: 'D1', KOMPAS: fakeKv(), TOKEN_KEY: TEST_TOKEN_KEY };
}
const store = (env: Env) => createStore(env.KOMPAS!, TEST_TOKEN_KEY);

function setup(env: Env, ...routes: Route[]) {
  const f = fakeFetch(graph, ...routes);
  const handler = createHandler({ fetch: f, now: () => 5000, routes: [createMembersRoute()] });
  const call = (method: string, path: string, opts: { drive?: string; body?: unknown } = {}) =>
    handler(
      new Request(BASE + path, {
        method,
        headers: { Authorization: `Bearer good-${opts.drive ?? 'd1'}` },
        body: opts.body === undefined || method === 'GET' ? undefined : JSON.stringify(opts.body),
      }),
      env,
    );
  return { f, call };
}
const revoke: Route = (url) => (url === REVOKE_URL ? { body: {} } : undefined);

test('owner lists the invite list: owner first, then members by time with Google state', async () => {
  const env = newEnv();
  await store(env).addMember('d3', 'Later', 20);
  await store(env).addMember('d2', 'Eva', 10);
  await store(env).setGoogleToken('d2', 'R2');
  const res = await setup(env).call('GET', '/members');
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({
    members: [
      { driveId: 'd1', name: 'You', addedAt: 0, googleConnected: false, owner: true },
      { driveId: 'd2', name: 'Eva', addedAt: 10, googleConnected: true, owner: false },
      { driveId: 'd3', name: 'Later', addedAt: 20, googleConnected: false, owner: false },
    ],
  });
});

test('owner row shows the owner Google state', async () => {
  const env = newEnv();
  await store(env).setGoogleToken('d1', 'R1');
  const body = (await (await setup(env).call('GET', '/members')).json()) as { members: { googleConnected: boolean }[] };
  expect(body.members[0].googleConnected).toBe(true);
});

test('PUT adds a member with a trimmed name and a normalized id', async () => {
  const env = newEnv();
  const res = await setup(env).call('PUT', '/members/%20AbC%20', { body: { name: ' Eva ' } });
  expect(res.status).toBe(204);
  expect(JSON.parse(env.KOMPAS.data.get('member:abc')!)).toEqual({ name: 'Eva', addedAt: 5000 });
});

test('PUT on an existing member renames them and keeps when they were added', async () => {
  const env = newEnv();
  await store(env).addMember('d2', 'Eva', 10);
  expect((await setup(env).call('PUT', '/members/d2', { body: { name: 'Eva B' } })).status).toBe(204);
  expect(JSON.parse(env.KOMPAS.data.get('member:d2')!)).toEqual({ name: 'Eva B', addedAt: 10 });
});

test.each([
  ['empty name', '/members/abc', { name: '   ' }],
  ['missing name', '/members/abc', {}],
  ['name over 60 characters', '/members/abc', { name: 'x'.repeat(61) }],
  ['empty id', '/members/%20%20', { name: 'Eva' }],
])('PUT with %s is refused', async (_label, path, body) => {
  const env = newEnv();
  const res = await setup(env).call('PUT', path, { body });
  expect(res.status).toBe(400);
  expect(await res.json()).toEqual({ error: 'bad-member' });
  expect(env.KOMPAS.data.size).toBe(0);
});

test('PUT with a body that is not JSON is refused', async () => {
  const env = newEnv();
  const handler = createHandler({ fetch: fakeFetch(graph), now: () => 0, routes: [createMembersRoute()] });
  const res = await handler(
    new Request(BASE + '/members/abc', { method: 'PUT', headers: { Authorization: 'Bearer good-d1' }, body: 'nope' }),
    env,
  );
  expect(res.status).toBe(400);
  expect(await res.json()).toEqual({ error: 'bad-member' });
});

test('DELETE removes the member and their Google approval and revokes it', async () => {
  const env = newEnv();
  await store(env).addMember('d2', 'Eva', 1);
  await store(env).setGoogleToken('d2', 'R2');
  const { f, call } = setup(env, revoke);
  const res = await call('DELETE', '/members/D2');
  expect(res.status).toBe(204);
  expect(env.KOMPAS.data.has('member:d2')).toBe(false);
  expect(env.KOMPAS.data.has('google:d2')).toBe(false);
  const calls = f.calls.filter((c) => c.url === REVOKE_URL);
  expect(calls).toHaveLength(1);
  expect(new URLSearchParams(calls[0].body).get('token')).toBe('R2');
});

test('DELETE of an id not on the list is 204 and still drops a stored approval', async () => {
  const env = newEnv();
  await store(env).setGoogleToken('d9', 'R9');
  const res = await setup(env, revoke).call('DELETE', '/members/d9');
  expect(res.status).toBe(204);
  expect(env.KOMPAS.data.has('google:d9')).toBe(false);
});

test.each([['DELETE'], ['PUT']])('%s of the owner own id is refused, in any spelling', async (method) => {
  const env = newEnv();
  const res = await setup(env).call(method, '/members/%20d1%20', { body: { name: 'Me' } });
  expect(res.status).toBe(400);
  expect(await res.json()).toEqual({ error: 'owner' });
  expect(env.KOMPAS.data.size).toBe(0);
});

test.each([
  ['GET', '/members'],
  ['PUT', '/members/d3'],
  ['DELETE', '/members/d2'],
])('a member calling %s %s gets owner-only', async (method, path) => {
  const env = newEnv();
  await store(env).addMember('d2', 'Eva', 1);
  const res = await setup(env).call(method, path, { drive: 'd2', body: { name: 'X' } });
  expect(res.status).toBe(403);
  expect(await res.json()).toEqual({ error: 'owner-only' });
  expect(env.KOMPAS.data.has('member:d3')).toBe(false);
  expect(env.KOMPAS.data.has('member:d2')).toBe(true);
});

test('other methods get 405 and other paths are not this route', async () => {
  const env = newEnv();
  const { call } = setup(env);
  expect((await call('POST', '/members')).status).toBe(405);
  expect(await (await call('PUT', '/members')).json()).toEqual({ error: 'method' });
  expect((await call('GET', '/members/d2')).status).toBe(405);
  expect((await call('PATCH', '/members/d2')).status).toBe(405);
  expect((await call('GET', '/membersx')).status).toBe(404);
});
