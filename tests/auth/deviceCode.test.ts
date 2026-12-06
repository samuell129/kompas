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
    .mockResolvedValueOnce(json(tokens));
  const p = auth.signIn();
  await jest.advanceTimersByTimeAsync(2000);
  await p;
  expect(fetchMock).toHaveBeenCalledTimes(3);
  expect(fetchMock.mock.calls[1][0]).toContain('/oauth2/v2.0/token');
  expect(fetchMock.mock.calls[1][1].body).toContain('device_code');
  expect(Object.values(store).join('')).toContain('RT');
  expect(await auth.isSignedIn()).toBe(true);
  expect(await auth.getAccessToken()).toBe('AT');
});

test('getAccessToken refreshes when expired', async () => {
  store['kompas.auth'] = JSON.stringify({ accessToken: 'OLD', refreshToken: 'RT', expiresAt: Date.now() - 1000 });
  fetchMock.mockResolvedValueOnce(json({ access_token: 'NEW', refresh_token: 'RT2', expires_in: 3600 }));
  expect(await auth.getAccessToken()).toBe('NEW');
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(fetchMock.mock.calls[0][1].body).toContain('grant_type=refresh_token');
  expect(store['kompas.auth']).toContain('RT2');
});

test('getAccessToken throws Unauthorized when refresh returns invalid_grant', async () => {
  store['kompas.auth'] = JSON.stringify({ accessToken: 'OLD', refreshToken: 'RT', expiresAt: Date.now() - 1000 });
  fetchMock.mockResolvedValueOnce(json({ error: 'invalid_grant' }, false));
  await expect(auth.getAccessToken()).rejects.toBeInstanceOf(Unauthorized);
});

const seed = (expiresInMs: number) => {
  store['kompas.auth'] = JSON.stringify({ accessToken: 'OLD', refreshToken: 'RT', expiresAt: Date.now() + expiresInMs });
};
const refreshed = () => json({ access_token: 'NEW', refresh_token: 'RT2', expires_in: 3600 });

test('slow_down grows the poll interval by 5 s', async () => {
  fetchMock
    .mockResolvedValueOnce(json(deviceCode))
    .mockResolvedValueOnce(json({ error: 'slow_down' }, false))
    .mockResolvedValueOnce(json(tokens));
  const p = auth.signIn();
  await jest.advanceTimersByTimeAsync(1000);
  expect(fetchMock).toHaveBeenCalledTimes(2);
  await jest.advanceTimersByTimeAsync(5999);
  expect(fetchMock).toHaveBeenCalledTimes(2);
  await jest.advanceTimersByTimeAsync(1);
  await p;
  expect(fetchMock).toHaveBeenCalledTimes(3);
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
  expect(store['kompas.auth']).toBeUndefined();
  expect(await auth.isSignedIn()).toBe(false);
});

test('concurrent getAccessToken calls share one refresh', async () => {
  seed(-1000);
  fetchMock.mockResolvedValueOnce(refreshed());
  const [a, b] = await Promise.all([auth.getAccessToken(), auth.getAccessToken()]);
  expect([a, b]).toEqual(['NEW', 'NEW']);
  expect(fetchMock).toHaveBeenCalledTimes(1);
});
