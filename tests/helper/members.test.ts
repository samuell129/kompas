/** @jest-environment node */
import { createMemberCheck } from '../../helper/src/members';
import { createHandler, type Route } from '../../helper/src/index';
import type { Ctx } from '../../helper/src/http';
import { fakeFetch, graph } from './fakeFetch';
import { fakeKv, TEST_TOKEN_KEY } from './fakeKv';

const member = JSON.stringify({ name: 'Friend', addedAt: 1 });
const mkEnv = (extra: Record<string, unknown> = {}) => ({ OWNER_DRIVE_ID: 'd1', KOMPAS: fakeKv(), TOKEN_KEY: TEST_TOKEN_KEY, ...extra });

test("the owner's token passes, whatever the case of the ids", async () => {
  const check = createMemberCheck(fakeFetch(graph), () => 0);
  expect(await check('good-D1', mkEnv({ OWNER_DRIVE_ID: ' D1 ' }))).toMatchObject({ role: 'owner', driveId: 'd1' });
});

test('an invited member passes, a stranger does not', async () => {
  const env = mkEnv();
  env.KOMPAS.data.set('member:d2', member);
  const check = createMemberCheck(fakeFetch(graph), () => 0);
  expect(await check('good-D2', env)).toMatchObject({ role: 'member', driveId: 'd2' });
  expect(await check('good-D3', env)).toMatchObject({ role: 'not-member', driveId: 'd3' });
});

test('a removed member is refused on the next request', async () => {
  const env = mkEnv();
  env.KOMPAS.data.set('member:d2', member);
  const f = fakeFetch(graph);
  const check = createMemberCheck(f, () => 0);
  expect((await check('good-D2', env)) as { role: string }).toMatchObject({ role: 'member' });
  await env.KOMPAS.delete('member:d2');
  expect(await check('good-D2', env)).toMatchObject({ role: 'not-member', driveId: 'd2' });
  expect(f.calls).toHaveLength(1);
});

test('Graph answering 401 means a bad token', async () => {
  const check = createMemberCheck(fakeFetch(graph), () => 0);
  expect(await check('expired', mkEnv())).toBe('bad-token');
});

test('Graph failing (503) is not a bad token', async () => {
  const check = createMemberCheck(fakeFetch(graph), () => 0);
  expect(await check('graph-down', mkEnv())).toBe('graph-down');
});

test('without OWNER_DRIVE_ID, KOMPAS or TOKEN_KEY nothing passes', async () => {
  const check = createMemberCheck(fakeFetch(graph), () => 0);
  expect(await check('good-D1', mkEnv({ OWNER_DRIVE_ID: undefined }))).toBe('not-set-up');
  expect(await check('good-D1', mkEnv({ KOMPAS: undefined }))).toBe('not-set-up');
  expect(await check('good-D1', mkEnv({ TOKEN_KEY: undefined }))).toBe('not-set-up');
});

test('a TOKEN_KEY that is not 32 bytes of base64 counts as not set up', async () => {
  const check = createMemberCheck(fakeFetch(graph), () => 0);
  expect(await check('good-D1', mkEnv({ TOKEN_KEY: 'not base64!' }))).toBe('not-set-up');
  expect(await check('good-D1', mkEnv({ TOKEN_KEY: btoa('too short') }))).toBe('not-set-up');
});

test('a checked token is not checked again for 10 minutes', async () => {
  let now = 1_000;
  const f = fakeFetch(graph);
  const check = createMemberCheck(f, () => now);
  const env = mkEnv();
  await check('good-D1', env);
  await check('good-D1', env);
  expect(f.calls).toHaveLength(1);
  now += 10 * 60_000 + 1;
  await check('good-D1', env);
  expect(f.calls).toHaveLength(2);
});

describe('through the handler', () => {
  const call = (path: string, token: string, env: Record<string, unknown>, routes: Route[] = []) =>
    createHandler({ fetch: fakeFetch(graph), now: () => 0, routes })(
      new Request('https://h.example' + path, { headers: { Authorization: `Bearer ${token}` } }),
      env as never,
    );

  test('a non-member is refused 403 not-member, but /whoami still answers', async () => {
    const env = mkEnv();
    const res = await call('/calendars', 'good-D2', env);
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'not-member' });
    const who = await call('/whoami', 'good-D2', env);
    expect(who.status).toBe(200);
    expect(await who.json()).toEqual({ driveId: 'd2', role: 'not-member', setUp: true });
  });

  test('/whoami tells an invited member their role', async () => {
    const env = mkEnv();
    env.KOMPAS.data.set('member:d2', member);
    expect(await (await call('/whoami', 'good-D2', env)).json()).toEqual({ driveId: 'd2', role: 'member', setUp: true });
  });

  test('a member reaches a route with their own drive id, role and a working store', async () => {
    const env = mkEnv();
    env.KOMPAS.data.set('member:d2', member);
    let seen: Ctx | null = null;
    const probe: Route = async (ctx) => {
      seen = ctx;
      return new Response(JSON.stringify(await ctx.store.member(ctx.driveId)), { status: 200 });
    };
    const res = await call('/anything', 'good-D2', env, [probe]);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ name: 'Friend', addedAt: 1 });
    expect(seen).toMatchObject({ driveId: 'd2', role: 'member' });
  });

  test('a malformed TOKEN_KEY → 403 not-set-up', async () => {
    const res = await call('/calendars', 'good-D1', mkEnv({ TOKEN_KEY: 'not base64!' }));
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'not-set-up' });
  });

  test('a missing TOKEN_KEY → 403 not-set-up', async () => {
    const res = await call('/calendars', 'good-D1', mkEnv({ TOKEN_KEY: undefined }));
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'not-set-up' });
  });
});
