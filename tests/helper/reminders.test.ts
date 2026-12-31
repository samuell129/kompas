/** @jest-environment node */
import { createHandler, Reminders } from '../../helper/src/index';
import { remindersRoute } from '../../helper/src/reminders';
import { fromB64u, toB64u } from '../../src/reminders/webPush';
import { fakeFetch, graph } from './fakeFetch';
import { fakeKv, TEST_TOKEN_KEY } from './fakeKv';

const APPLE = 'https://web.push.apple.com/abc';
const BODY = 'AAECAwQ';

/** Cloudflare's per-person object: its storage and one alarm. */
function setup(status: number | (() => number) = 201) {
  let now = Date.UTC(2026, 11, 31, 12);
  const data = new Map<string, unknown>();
  let alarm: number | null = null;
  const sent: { url: string; init: RequestInit }[] = [];
  const web = (async (url: string, init: RequestInit) => {
    sent.push({ url: String(url), init });
    const s = typeof status === 'function' ? status() : status;
    if (s === 0) throw new Error('no network');
    return new Response(null, { status: s });
  }) as unknown as typeof fetch;
  const state = {
    storage: {
      get: async (k: string) => structuredClone(data.get(k)),
      put: async (k: string, v: unknown) => void data.set(k, structuredClone(v)),
      setAlarm: async (at: number) => void (alarm = at),
      deleteAlarm: async () => void (alarm = null),
    },
  };
  const objects = new Map<string, Reminders>();
  const REMINDERS = {
    idFromName: (n: string) => n,
    get: (id: string) => {
      if (!objects.has(id)) objects.set(id, new Reminders(state as never, {}, { fetch: web, now: () => now }));
      return { fetch: (r: Request) => objects.get(id)!.fetch(r) };
    },
  };
  const handler = createHandler({ fetch: fakeFetch(graph), now: () => now, routes: [remindersRoute] });
  const call = async (path: string, method = 'GET', body?: unknown, token = 'good-D1') => {
    const env = { OWNER_DRIVE_ID: 'd1', KOMPAS: fakeKv(), TOKEN_KEY: TEST_TOKEN_KEY, REMINDERS };
    const res = await handler(
      new Request('https://h.example' + path, {
        method,
        headers: { Authorization: `Bearer ${token}` },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
      env as never,
    );
    return { status: res.status, body: res.status === 204 ? null : await res.json() };
  };
  return {
    call,
    sent,
    data,
    objects,
    now: () => now,
    pass: (ms: number) => void (now += ms),
    alarm: () => alarm,
    /** Cloudflare calls alarm() when its time comes. */
    ring: async () => {
      now = Math.max(now, alarm ?? now);
      alarm = null;
      await objects.values().next().value!.alarm();
    },
  };
}
const item = (at: number, to = APPLE) => ({ at, to, body: BODY });

test('each person has one key pair, made once; only the public half leaves the helper', async () => {
  const s = setup();
  const a = await s.call('/reminders');
  expect(a.status).toBe(200);
  expect(fromB64u(a.body.key)).toHaveLength(65);
  expect((await s.call('/reminders')).body.key).toBe(a.body.key);
  expect(JSON.stringify(a.body)).not.toContain('"d"');
});

test('a stranger gets nothing', async () => {
  expect((await setup().call('/reminders', 'GET', undefined, 'good-D2')).status).toBe(403);
});

test('a reminder goes out at its time, signed for that push service, and is then forgotten', async () => {
  const s = setup();
  const { key } = (await s.call('/reminders')).body;
  const at = s.now() + 60_000;
  expect((await s.call('/reminders', 'PUT', { items: [item(at + 60_000), item(at)] })).status).toBe(204);
  expect(s.alarm()).toBe(at);
  await s.ring();
  expect(s.sent).toHaveLength(1);
  const { url, init } = s.sent[0];
  expect(url).toBe(APPLE);
  const h = init.headers as Record<string, string>;
  expect(h['Content-Encoding']).toBe('aes128gcm');
  expect(Number(h.TTL)).toBeGreaterThan(0);
  expect(toB64u(init.body as Uint8Array)).toBe(BODY);
  const [, jwt, k] = /^vapid t=(.+), k=(.+)$/.exec(h.Authorization)!;
  expect(k).toBe(key);
  const [head, claims, sig] = jwt.split('.');
  const c = JSON.parse(new TextDecoder().decode(fromB64u(claims)));
  expect(c.aud).toBe('https://web.push.apple.com');
  expect(c.exp).toBeLessThanOrEqual(at / 1000 + 24 * 3600);
  const pub = await crypto.subtle.importKey('raw', fromB64u(key), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  expect(
    await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, fromB64u(sig), new TextEncoder().encode(`${head}.${claims}`)),
  ).toBe(true);
  // The later one waits for its own time.
  expect(s.alarm()).toBe(at + 60_000);
  await s.ring();
  expect(s.sent).toHaveLength(2);
  expect(s.alarm()).toBeNull();
  expect(JSON.stringify([...s.data])).not.toContain(BODY);
});

test('a new list takes the place of the old one; an empty list clears the alarm', async () => {
  const s = setup();
  await s.call('/reminders', 'PUT', { items: [item(s.now() + 1000)] });
  await s.call('/reminders', 'PUT', { items: [item(s.now() + 9000)] });
  expect(s.alarm()).toBe(s.now() + 9000);
  await s.call('/reminders', 'PUT', { items: [] });
  expect(s.alarm()).toBeNull();
});

test('a reminder already due is not lost when a new list comes at that very moment', async () => {
  const s = setup();
  const at = s.now() + 1000;
  await s.call('/reminders', 'PUT', { items: [item(at)] });
  s.pass(1000);
  await s.call('/reminders', 'PUT', { items: [item(at + 60_000)] });
  await s.ring();
  expect(s.sent).toHaveLength(1);
  expect(s.alarm()).toBe(at + 60_000);
});

test('the test message comes in ten seconds, a new list leaves it be, and its result can be read', async () => {
  const s = setup();
  expect((await s.call('/reminders/test', 'POST', { to: APPLE, body: BODY })).status).toBe(204);
  expect(s.alarm()).toBe(s.now() + 10_000);
  await s.call('/reminders', 'PUT', { items: [] });
  await s.ring();
  expect(s.sent).toHaveLength(1);
  expect((await s.call('/reminders')).body.last).toEqual({ at: s.now(), status: 201 });
});

test('a push service in trouble is tried again a few times; an address that is gone is not', async () => {
  const s = setup(() => (s.sent.length < 3 ? [503, 0][s.sent.length - 1] : 201));
  await s.call('/reminders', 'PUT', { items: [item(s.now() + 1000)] });
  await s.ring();
  expect(s.alarm()).toBe(s.now() + 60_000);
  await s.ring();
  await s.ring();
  expect(s.sent).toHaveLength(3);
  expect(s.alarm()).toBeNull();

  const never = setup(500);
  await never.call('/reminders', 'PUT', { items: [item(never.now() + 1000)] });
  for (let i = 0; i < 20 && never.alarm() !== null; i++) await never.ring();
  expect(never.sent).toHaveLength(5);

  const gone = setup(410);
  await gone.call('/reminders', 'PUT', { items: [item(gone.now() + 1000)] });
  await gone.ring();
  expect(gone.alarm()).toBeNull();
  expect((await gone.call('/reminders')).body.last.status).toBe(410);
});

test('a list saved while a reminder is on its way is not lost', async () => {
  const s = setup(() => {
    void s.call('/reminders', 'PUT', { items: [item(s.now() + 5000)] });
    return 201;
  });
  await s.call('/reminders', 'PUT', { items: [item(s.now() + 1000)] });
  await s.ring();
  await new Promise((r) => setTimeout(r, 20));
  expect(s.alarm()).toBe(s.now() + 5000);
});

test.each([
  ['an address that is no push service', { items: [item(9e12, 'https://evil.example/x')] }],
  ['a look-alike address', { items: [item(9e12, 'https://web.push.apple.com.evil.example/x')] }],
  ['plain http', { items: [item(9e12, 'http://web.push.apple.com/x')] }],
  ['no time', { items: [{ to: APPLE, body: BODY }] }],
  ['a body that is not base64', { items: [{ at: 9e12, to: APPLE, body: '<x>' }] }],
  ['a body too long for a push', { items: [{ at: 9e12, to: APPLE, body: 'A'.repeat(6000) }] }],
  ['too many', { items: Array.from({ length: 301 }, () => item(9e12)) }],
  ['no list', {}],
])('refused: %s', async (_, body) => {
  const s = setup();
  expect((await s.call('/reminders', 'PUT', body)).status).toBe(400);
  expect(s.alarm()).toBeNull();
});

test('a helper without the new storage says so', async () => {
  const handler = createHandler({ fetch: fakeFetch(graph), now: () => 0, routes: [remindersRoute] });
  const env = { OWNER_DRIVE_ID: 'd1', KOMPAS: fakeKv(), TOKEN_KEY: TEST_TOKEN_KEY };
  const res = await handler(new Request('https://h.example/reminders', { headers: { Authorization: 'Bearer good-D1' } }), env as never);
  expect(res.status).toBe(403);
});
