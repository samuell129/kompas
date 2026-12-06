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
