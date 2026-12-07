const store: Record<string, string> = {};
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (k: string) => (k in store ? store[k] : null)),
  setItemAsync: jest.fn(async (k: string, v: string) => {
    store[k] = v;
  }),
  deleteItemAsync: jest.fn(async (k: string) => {
    delete store[k];
  }),
}));

import { auth } from '../../src/auth/auth.native';
import { Unauthorized } from '../../src/auth/types';
import { Offline } from '../../src/graph/GraphClient';

const REFRESH = 'kompas.auth.refresh';
const ACCESS = 'kompas.auth.access';
const OLD = 'kompas.auth';
const seedTokens = (accessToken: string, expiresAt: number) => {
  store[REFRESH] = 'RT';
  store[ACCESS] = JSON.stringify({ accessToken, expiresAt });
};

const json = (body: unknown, ok = true) => ({ ok, status: ok ? 200 : 400, json: async () => body });
const fetchMock = jest.fn();

beforeEach(() => {
  jest.useFakeTimers();
  for (const k of Object.keys(store)) delete store[k];
  fetchMock.mockReset();
  (globalThis as any).fetch = fetchMock;
});
afterEach(() => jest.useRealTimers());

const deviceCode = {
  user_code: 'ABCD-1234',
  verification_uri: 'https://microsoft.com/devicelogin',
  device_code: 'x',
  interval: 1,
};
const tokens = { access_token: 'AT', refresh_token: 'RT', expires_in: 3600 };

test('signIn calls onDeviceCode with user_code and verification_uri', async () => {
  fetchMock.mockResolvedValueOnce(json(deviceCode)).mockResolvedValueOnce(json(tokens));
  const cb = jest.fn();
  const p = auth.signIn(cb);
  await jest.advanceTimersByTimeAsync(1000);
  await p;
  expect(cb).toHaveBeenCalledWith('ABCD-1234', 'https://microsoft.com/devicelogin');
  expect(fetchMock.mock.calls[0][0]).toContain('/oauth2/v2.0/devicecode');
});

test('signIn polls through authorization_pending and stores refresh token', async () => {
  fetchMock
    .mockResolvedValueOnce(json(deviceCode))
    .mockResolvedValueOnce(json({ error: 'authorization_pending' }, false))
    .mockResolvedValueOnce(json(tokens))
    .mockResolvedValueOnce(json({ id: 'acc' }));
  const p = auth.signIn();
  await jest.advanceTimersByTimeAsync(2000);
  await p;
  expect(fetchMock).toHaveBeenCalledTimes(4);
  expect(fetchMock.mock.calls[1][0]).toContain('/oauth2/v2.0/token');
  expect(fetchMock.mock.calls[1][1].body).toContain('device_code');
  expect(Object.values(store).join('')).toContain('RT');
  expect(await auth.isSignedIn()).toBe(true);
  expect(await auth.getAccessToken()).toBe('AT');
});

test('getAccessToken refreshes when expired', async () => {
  seedTokens('OLD', Date.now() - 1000);
  fetchMock.mockResolvedValueOnce(json({ access_token: 'NEW', refresh_token: 'RT2', expires_in: 3600 }));
  expect(await auth.getAccessToken()).toBe('NEW');
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(fetchMock.mock.calls[0][1].body).toContain('grant_type=refresh_token');
  expect(store[REFRESH]).toBe('RT2');
  expect(JSON.parse(store[ACCESS]).accessToken).toBe('NEW');
});

test('getAccessToken throws Unauthorized when refresh returns invalid_grant', async () => {
  seedTokens('OLD', Date.now() - 1000);
  fetchMock.mockResolvedValueOnce(json({ error: 'invalid_grant' }, false));
  await expect(auth.getAccessToken()).rejects.toBeInstanceOf(Unauthorized);
});

const seed = (expiresInMs: number) => seedTokens('OLD', Date.now() + expiresInMs);
const refreshed = () => json({ access_token: 'NEW', refresh_token: 'RT2', expires_in: 3600 });

test('slow_down grows the poll interval by 5 s', async () => {
  fetchMock
    .mockResolvedValueOnce(json(deviceCode))
    .mockResolvedValueOnce(json({ error: 'slow_down' }, false))
    .mockResolvedValueOnce(json(tokens))
    .mockResolvedValueOnce(json({ id: 'acc' }));
  const p = auth.signIn();
  await jest.advanceTimersByTimeAsync(1000);
  expect(fetchMock).toHaveBeenCalledTimes(2);
  await jest.advanceTimersByTimeAsync(5999);
  expect(fetchMock).toHaveBeenCalledTimes(2);
  await jest.advanceTimersByTimeAsync(1);
  await p;
  expect(fetchMock).toHaveBeenCalledTimes(4); // device code, slow_down, tokens, GET /me
});

test('expired_token rejects signIn', async () => {
  fetchMock.mockResolvedValueOnce(json(deviceCode)).mockResolvedValueOnce(json({ error: 'expired_token' }, false));
  const p = auth.signIn();
  const assertion = expect(p).rejects.toThrow(/expired_token/);
  await jest.advanceTimersByTimeAsync(1000);
  await assertion;
});

test('signIn rejects when the deadline passes', async () => {
  fetchMock.mockResolvedValueOnce(json({ ...deviceCode, expires_in: 2 }));
  fetchMock.mockResolvedValue(json({ error: 'authorization_pending' }, false));
  const p = auth.signIn();
  const assertion = expect(p).rejects.toThrow(/timed out/);
  await jest.advanceTimersByTimeAsync(5000);
  await assertion;
});

test('token expiring in 30 s is refreshed (60 s skew)', async () => {
  seed(30_000);
  fetchMock.mockResolvedValueOnce(refreshed());
  expect(await auth.getAccessToken()).toBe('NEW');
});

test('token expiring in 120 s is not refreshed', async () => {
  seed(120_000);
  expect(await auth.getAccessToken()).toBe('OLD');
  expect(fetchMock).not.toHaveBeenCalled();
});

test('forceRefresh refreshes a valid token', async () => {
  seed(3_600_000);
  fetchMock.mockResolvedValueOnce(refreshed());
  expect(await auth.getAccessToken(true)).toBe('NEW');
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

test('invalid_grant clears the secure store', async () => {
  seed(-1000);
  fetchMock.mockResolvedValueOnce(json({ error: 'invalid_grant' }, false));
  await expect(auth.getAccessToken()).rejects.toBeInstanceOf(Unauthorized);
  expect(store[REFRESH]).toBeUndefined();
  expect(store[ACCESS]).toBeUndefined();
  expect(await auth.isSignedIn()).toBe(false);
});

test('concurrent getAccessToken calls share one refresh', async () => {
  seed(-1000);
  fetchMock.mockResolvedValueOnce(refreshed());
  const [a, b] = await Promise.all([auth.getAccessToken(), auth.getAccessToken()]);
  expect([a, b]).toEqual(['NEW', 'NEW']);
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

test('refresh and access tokens are stored under separate keys (SecureStore item size)', async () => {
  fetchMock.mockResolvedValueOnce(json(deviceCode)).mockResolvedValueOnce(json(tokens));
  fetchMock.mockResolvedValue(json({ id: 'acc-1' })); // GET /me after sign-in
  const p = auth.signIn();
  await jest.advanceTimersByTimeAsync(1000);
  await p;
  expect(store[REFRESH]).toBe('RT');
  expect(store[ACCESS]).not.toContain('RT');
  expect(JSON.parse(store[ACCESS]).accessToken).toBe('AT');
  expect(store[OLD]).toBeUndefined();
});

test('migrates the old single key: split into two keys, old key deleted', async () => {
  store[OLD] = JSON.stringify({ accessToken: 'OLD', refreshToken: 'RTold', expiresAt: Date.now() + 3_600_000 });
  expect(await auth.isSignedIn()).toBe(true);
  expect(await auth.getAccessToken()).toBe('OLD');
  expect(store[OLD]).toBeUndefined();
  expect(store[REFRESH]).toBe('RTold');
  expect(JSON.parse(store[ACCESS]).accessToken).toBe('OLD');
});

test('signOut removes every token key', async () => {
  seed(3_600_000);
  store[OLD] = 'x';
  await auth.signOut();
  expect(store[REFRESH]).toBeUndefined();
  expect(store[ACCESS]).toBeUndefined();
  expect(store[OLD]).toBeUndefined();
});

test('refresh while offline (fetch TypeError) throws Offline and keeps the tokens', async () => {
  seed(-1000);
  fetchMock.mockRejectedValueOnce(new TypeError('Network request failed'));
  await expect(auth.getAccessToken()).rejects.toBeInstanceOf(Offline);
  expect(store[REFRESH]).toBe('RT');
});

test('device code request while offline throws Offline', async () => {
  fetchMock.mockRejectedValueOnce(new TypeError('Network request failed'));
  await expect(auth.signIn()).rejects.toBeInstanceOf(Offline);
});

test('a network blip while polling keeps polling', async () => {
  fetchMock
    .mockResolvedValueOnce(json(deviceCode))
    .mockRejectedValueOnce(new TypeError('Network request failed'))
    .mockResolvedValueOnce(json(tokens))
    .mockResolvedValue(json({ id: 'acc-1' }));
  const p = auth.signIn();
  await jest.advanceTimersByTimeAsync(2000);
  await p;
  expect(store[REFRESH]).toBe('RT');
});

test.each(['interaction_required', 'consent_required', 'invalid_grant'])(
  'refresh error %s means Unauthorized (signed out)',
  async (error) => {
    seed(-1000);
    fetchMock.mockResolvedValueOnce(json({ error }, false));
    await expect(auth.getAccessToken()).rejects.toBeInstanceOf(Unauthorized);
    expect(await auth.isSignedIn()).toBe(false);
  },
);

test('other refresh errors are plain errors and keep the sign-in', async () => {
  seed(-1000);
  fetchMock.mockResolvedValueOnce(json({ error: 'temporarily_unavailable' }, false));
  const e = await auth.getAccessToken().catch((x) => x);
  expect(e).not.toBeInstanceOf(Unauthorized);
  expect(await auth.isSignedIn()).toBe(true);
});

test('sign-in remembers the account id from GET /me', async () => {
  fetchMock
    .mockResolvedValueOnce(json(deviceCode))
    .mockResolvedValueOnce(json(tokens))
    .mockResolvedValueOnce(json({ id: 'acc-1' }));
  const p = auth.signIn();
  await jest.advanceTimersByTimeAsync(1000);
  await p;
  expect(fetchMock.mock.calls[2][0]).toBe('https://graph.microsoft.com/v1.0/me?$select=id');
  expect(fetchMock.mock.calls[2][1].headers.Authorization).toBe('Bearer AT');
  expect(await auth.getAccountId()).toBe('acc-1');
});

test('getAccountId looks the id up once when it was never stored (older sign-in)', async () => {
  seed(3_600_000);
  fetchMock.mockResolvedValueOnce(json({ id: 'acc-2' }));
  expect(await auth.getAccountId()).toBe('acc-2');
  expect(await auth.getAccountId()).toBe('acc-2');
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

test('getAccountId is null when signed out or the lookup fails', async () => {
  expect(await auth.getAccountId()).toBeNull();
  seed(3_600_000);
  fetchMock.mockRejectedValueOnce(new TypeError('offline'));
  expect(await auth.getAccountId()).toBeNull();
});
