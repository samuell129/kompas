import { createHelperClient, HelperError } from '../../src/calendar/helperClient';

const BASE = 'https://helper.example';

function fetcher(...answers: (Response | Error)[]) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fn = jest.fn(async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const next = answers.shift();
    if (!next) throw new Error('no more answers');
    if (next instanceof Error) throw next;
    return next;
  });
  return { fn: fn as unknown as typeof fetch, calls };
}
const res = (status: number, body?: unknown) => new Response(body === undefined ? null : JSON.stringify(body), { status });

async function kindOf(p: Promise<unknown>) {
  try {
    await p;
    return 'resolved';
  } catch (e) {
    return e instanceof HelperError ? e.kind : String(e);
  }
}

test('sends the Microsoft token and reads calendars', async () => {
  const f = fetcher(res(200, { calendars: [{ id: 'a', name: 'A', color: '#fff', primary: true }] }));
  const client = createHelperClient(BASE, async () => 'T1', f.fn);
  expect(await client.calendars()).toEqual([{ id: 'a', name: 'A', color: '#fff', primary: true }]);
  expect(f.calls[0].url).toBe(`${BASE}/calendars`);
  expect(new Headers(f.calls[0].init.headers).get('Authorization')).toBe('Bearer T1');
});

test('a 401 gets a fresh token once and retries', async () => {
  const f = fetcher(res(401, { error: 'bad-token' }), res(200, { calendars: [] }));
  const getToken = jest.fn(async (force?: boolean) => (force ? 'fresh' : 'old'));
  const client = createHelperClient(BASE, getToken, f.fn);
  await client.calendars();
  expect(getToken).toHaveBeenLastCalledWith(true);
  expect(new Headers(f.calls[1].init.headers).get('Authorization')).toBe('Bearer fresh');
});

test('a second 401 (the token refused twice) → signed-out, not "another account"', async () => {
  const f = fetcher(res(401, { error: 'bad-token' }), res(401, { error: 'bad-token' }));
  expect(await kindOf(createHelperClient(BASE, async () => 'T', f.fn).calendars())).toBe('signed-out');
});

test('error kinds: google-auth, not-member, google-not-connected, gone, offline, failed', async () => {
  const kind = (r: Response | Error) => kindOf(createHelperClient(BASE, async () => 'T', fetcher(r).fn).calendars());
  expect(await kind(res(502, { error: 'google-auth' }))).toBe('google-auth');
  expect(await kind(res(403, { error: 'not-member' }))).toBe('not-member');
  expect(await kind(res(403, { error: 'something-else' }))).toBe('not-member');
  expect(await kind(res(403, { error: 'owner-only' }))).toBe('failed');
  expect(await kind(res(409, { error: 'google-not-connected' }))).toBe('google-not-connected');
  expect(await kind(res(403, { error: 'not-set-up' }))).toBe('not-set-up');
  expect(await kind(res(404, { error: 'gone' }))).toBe('gone');
  expect(await kind(new TypeError('Failed to fetch'))).toBe('offline');
  expect(await kind(res(500, { error: 'failed' }))).toBe('failed');
});

test("the invite list's refusals: owner (your own id) and bad-member (a bad id or name)", async () => {
  const kind = (r: Response) => kindOf(createHelperClient(BASE, async () => 'T', fetcher(r).fn).addMember('x', 'Eva'));
  expect(await kind(res(400, { error: 'owner' }))).toBe('owner');
  expect(await kind(res(400, { error: 'bad-member' }))).toBe('bad-member');
  expect(await kind(res(400, { error: 'something-else' }))).toBe('failed');
});

test('empty baseUrl → not-set-up without a request', async () => {
  const f = fetcher();
  expect(await kindOf(createHelperClient('', async () => 'T', f.fn).calendars())).toBe('not-set-up');
  expect(f.calls).toHaveLength(0);
});

test('signed out → signed-out without a request', async () => {
  const f = fetcher();
  const client = createHelperClient(
    BASE,
    async () => {
      throw new Error('Unauthorized');
    },
    f.fn,
  );
  expect(await kindOf(client.calendars())).toBe('signed-out');
  expect(f.calls).toHaveLength(0);
});

test('events, create, update, remove, series, verse and whoami use the helper routes', async () => {
  const f = fetcher(
    res(200, { events: [] }),
    res(200, { event: { id: 'n' } }),
    res(200, { event: {} }),
    res(204),
    res(200, { title: 'S', count: 3 }),
    res(200, { verse: '„x“ Jan 1:1', url: 'u' }),
    res(200, { driveId: 'D1', role: 'owner' }),
  );
  const c = createHelperClient(BASE, async () => 'T', f.fn);
  await c.events('2026-12-01', '2027-01-01', ['a@x', 'b#y']);
  await c.create('a@x', { summary: 'S' });
  await c.update('a@x', 'e1', 'all', { summary: 'S2' });
  await c.remove('a@x', 'e1', 'this');
  expect(await c.series('a@x', 'e1')).toEqual({ title: 'S', count: 3 });
  expect(await c.verse('509')).toBe('„x“ Jan 1:1');
  expect(await c.whoami()).toEqual({ driveId: 'D1', role: 'owner' });
  expect(f.calls.map((x) => `${x.init.method ?? 'GET'} ${x.url}`)).toEqual([
    `GET ${BASE}/events?from=2026-12-01&to=2027-01-01&calendars=a%40x%2Cb%23y`,
    `POST ${BASE}/events`,
    `PATCH ${BASE}/events/a%40x/e1`,
    `DELETE ${BASE}/events/a%40x/e1?scope=this`,
    `GET ${BASE}/events/a%40x/e1/series`,
    `GET ${BASE}/verse?version=509`,
    `GET ${BASE}/whoami`,
  ]);
  expect(JSON.parse(String(f.calls[2].init.body))).toEqual({ scope: 'all', event: { summary: 'S2' } });
});

test('ical posts the address in the body, never in the URL, and returns the text', async () => {
  const f = fetcher(new Response('BEGIN:VCALENDAR', { status: 200, headers: { 'Content-Type': 'text/calendar; charset=utf-8' } }));
  const c = createHelperClient(BASE, async () => 'T1', f.fn);
  expect(await c.ical('https://x.example/secret/a.ics')).toBe('BEGIN:VCALENDAR');
  expect(f.calls[0].url).toBe(`${BASE}/ical`);
  expect(f.calls[0].init.method).toBe('POST');
  expect(JSON.parse(String(f.calls[0].init.body))).toEqual({ url: 'https://x.example/secret/a.ics' });
});

test('ical failures: not-calendar, unreachable, too-large, and a stream cut short', async () => {
  const cut = new Response(new ReadableStream({ start: (c) => c.error(new Error('cut')) }), {
    status: 200,
    headers: { 'Content-Type': 'text/calendar; charset=utf-8' },
  });
  const f = fetcher(
    res(502, { error: 'ical', reason: 'not-calendar' }),
    res(502, { error: 'ical', reason: 'unreachable' }),
    res(502, { error: 'ical', reason: 'too-large' }),
    cut,
  );
  const c = createHelperClient(BASE, async () => 'T1', f.fn);
  expect(await kindOf(c.ical('https://x.example/a.ics'))).toBe('not-calendar');
  expect(await kindOf(c.ical('https://x.example/a.ics'))).toBe('unreachable');
  expect(await kindOf(c.ical('https://x.example/a.ics'))).toBe('too-large');
  expect(await kindOf(c.ical('https://x.example/a.ics'))).toBe('unreachable');
});

test('connect, disconnect and the member list use the helper routes', async () => {
  const members = [{ driveId: 'x', name: 'Eva', addedAt: '2026-12-01', googleConnected: false, owner: false }];
  const f = fetcher(res(200, { url: 'https://g.example/auth' }), res(204), res(200, { members }), res(204), res(204));
  const c = createHelperClient(BASE, async () => 'T', f.fn);
  expect(await c.connectGoogle()).toBe('https://g.example/auth');
  await c.disconnectGoogle();
  expect(await c.members()).toEqual(members);
  await c.addMember('x/y', 'Eva');
  await c.removeMember('x/y');
  expect(f.calls.map((x) => `${x.init.method ?? 'GET'} ${x.url}`)).toEqual([
    `POST ${BASE}/google/connect`,
    `POST ${BASE}/google/disconnect`,
    `GET ${BASE}/members`,
    `PUT ${BASE}/members/x%2Fy`,
    `DELETE ${BASE}/members/x%2Fy`,
  ]);
  expect(JSON.parse(String(f.calls[3].init.body))).toEqual({ name: 'Eva' });
});
