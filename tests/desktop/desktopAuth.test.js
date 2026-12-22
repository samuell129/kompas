// The PC app's own Microsoft sign-in (desktop/auth.js), run in Electron's main process.
const { createAuth } = require('../../desktop/auth');

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const idToken = `${b64({ alg: 'none' })}.${b64({ oid: 'OID', tid: 'TID' })}.sig`;

function setup(replies) {
  let saved = null;
  let clock = 1_000_000;
  const calls = [];
  const fetch = jest.fn(async (url, init) => {
    const body = Object.fromEntries(new URLSearchParams(init.body));
    calls.push({ url, body });
    const next = replies.shift();
    if (next instanceof Error) throw next;
    return { ok: next.status === undefined || next.status < 400, json: async () => next.json };
  });
  const auth = createAuth({
    fetch,
    store: { read: async () => saved, write: async (s) => void (saved = s), clear: async () => void (saved = null) },
    now: () => clock,
    sleep: async (ms) => void (clock += ms),
  });
  return { auth, calls, saved: () => saved, tick: (ms) => (clock += ms) };
}

const tokens = (n) => ({ access_token: `A${n}`, refresh_token: `R${n}`, expires_in: 3600, id_token: idToken });

test('signs in with a device code, shows the code, and keeps the sign-in', async () => {
  const s = setup([
    {
      json: { user_code: 'ABC123', verification_uri: 'https://microsoft.com/devicelogin', device_code: 'DC', interval: 5, expires_in: 900 },
    },
    { status: 400, json: { error: 'authorization_pending' } },
    { json: tokens(1) },
  ]);
  const onCode = jest.fn();
  await s.auth.signIn(onCode);
  expect(onCode).toHaveBeenCalledWith('ABC123', 'https://microsoft.com/devicelogin');
  expect(s.calls[0].body.scope).toContain('Files.ReadWrite.AppFolder');
  expect(s.calls[0].body.scope).toContain('offline_access');
  expect(await s.auth.isSignedIn()).toBe(true);
  expect(await s.auth.getAccountId()).toBe('OID.TID');
  expect(await s.auth.getAccessToken()).toBe('A1');
});

test('an expired access token is renewed with the refresh token, which is replaced', async () => {
  const s = setup([
    { json: { user_code: 'X', verification_uri: 'u', device_code: 'DC', interval: 1, expires_in: 900 } },
    { json: tokens(1) },
    { json: tokens(2) },
  ]);
  await s.auth.signIn(() => undefined);
  s.tick(3600 * 1000);
  expect(await s.auth.getAccessToken()).toBe('A2');
  expect(s.calls[2].body).toMatchObject({ grant_type: 'refresh_token', refresh_token: 'R1' });
  expect(s.saved().refreshToken).toBe('R2');
});

test('a refused refresh token signs out; no network says offline and keeps the sign-in', async () => {
  const s = setup([
    { json: { user_code: 'X', verification_uri: 'u', device_code: 'DC', interval: 1, expires_in: 900 } },
    { json: tokens(1) },
    new TypeError('fetch failed'),
    { status: 400, json: { error: 'invalid_grant' } },
  ]);
  await s.auth.signIn(() => undefined);
  await expect(s.auth.getAccessToken(true)).rejects.toMatchObject({ kind: 'offline' });
  expect(await s.auth.isSignedIn()).toBe(true);
  await expect(s.auth.getAccessToken(true)).rejects.toMatchObject({ kind: 'unauthorized' });
  expect(await s.auth.isSignedIn()).toBe(false);
});

test('signing out forgets the sign-in', async () => {
  const s = setup([
    { json: { user_code: 'X', verification_uri: 'u', device_code: 'DC', interval: 1, expires_in: 900 } },
    { json: tokens(1) },
  ]);
  await s.auth.signIn(() => undefined);
  await s.auth.signOut();
  expect(await s.auth.isSignedIn()).toBe(false);
  await expect(s.auth.getAccessToken()).rejects.toMatchObject({ kind: 'unauthorized' });
});

test('signing out while the sign-in is being renewed stays signed out', async () => {
  let saved = { accessToken: 'A1', refreshToken: 'R1', expiresAt: 0, accountId: 'x' };
  let answer;
  const auth = createAuth({
    fetch: () => new Promise((r) => (answer = () => r({ ok: true, json: async () => tokens(2) }))),
    store: { read: async () => saved, write: async (s) => void (saved = s), clear: async () => void (saved = null) },
  });
  const asked = auth.getAccessToken();
  await new Promise((r) => setTimeout(r, 0));
  await auth.signOut();
  answer();
  await expect(asked).rejects.toMatchObject({ kind: 'unauthorized' });
  expect(await auth.isSignedIn()).toBe(false);
});
