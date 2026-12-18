// Phase 6 flow 3 of 4: a sign-in survives closing the app. The phone keeps its sign-in in the
// device's secure store; a restart is a fresh copy of the auth module reading that store.
// Microsoft is a stand-in (fetch); a real sign-in after a real restart stays a check by hand.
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

type Auth = typeof import('../../src/auth/auth.native').auth;
const freshApp = (): Auth => {
  let a: Auth | undefined;
  jest.isolateModules(() => {
    a = require('../../src/auth/auth.native').auth;
  });
  return a!;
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

test('signed in, the app closed and opened again: still signed in, no new sign-in asked', async () => {
  fetchMock
    .mockResolvedValueOnce(
      json({ user_code: 'ABCD-1234', verification_uri: 'https://microsoft.com/devicelogin', device_code: 'x', interval: 1 }),
    )
    .mockResolvedValueOnce(json({ access_token: 'AT', refresh_token: 'RT', expires_in: 3600 }))
    .mockResolvedValueOnce(json({ id: 'acc' }));
  const first = freshApp();
  const p = first.signIn();
  await jest.advanceTimersByTimeAsync(1000);
  await p;

  const calls = fetchMock.mock.calls.length;
  const again = freshApp();
  expect(again).not.toBe(first);
  expect(await again.isSignedIn()).toBe(true);
  expect(await again.getAccessToken()).toBe('AT');
  expect(fetchMock.mock.calls.length).toBe(calls); // nothing asked of Microsoft
});

test('opened again a day later: the saved sign-in renews itself, still no sign-in screen', async () => {
  fetchMock
    .mockResolvedValueOnce(
      json({ user_code: 'ABCD-1234', verification_uri: 'https://microsoft.com/devicelogin', device_code: 'x', interval: 1 }),
    )
    .mockResolvedValueOnce(json({ access_token: 'AT', refresh_token: 'RT', expires_in: 3600 }))
    .mockResolvedValueOnce(json({ id: 'acc' }));
  const p = freshApp().signIn();
  await jest.advanceTimersByTimeAsync(1000);
  await p;

  jest.setSystemTime(Date.now() + 24 * 3600_000);
  fetchMock.mockResolvedValueOnce(json({ access_token: 'NEXT', refresh_token: 'RT2', expires_in: 3600 }));
  const again = freshApp();
  expect(await again.isSignedIn()).toBe(true);
  expect(await again.getAccessToken()).toBe('NEXT');
  expect(fetchMock.mock.calls.at(-1)![1].body).toContain('grant_type=refresh_token');
});
